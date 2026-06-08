import JSONModel from "sap/ui/model/json/JSONModel";
import MessageBox from "sap/m/MessageBox";
import MessageStrip from "sap/m/MessageStrip";
import Text from "sap/m/Text";
import Button from "sap/m/Button";
import BusyIndicator from "sap/m/BusyIndicator";
import Wizard from "sap/m/Wizard";
import WizardStep from "sap/m/WizardStep";
import Table from "sap/ui/table/Table";
import { FileUploader$ChangeEvent } from "sap/ui/unified/FileUploader";
import Event from "sap/ui/base/Event";

import BaseController from "./BaseController";
import { parseWorkbook, groupRows } from "../model/BomParser";
import { validateFile, validateRows } from "../model/BomValidator";
import { downloadTemplate } from "../util/TemplateGenerator";
import { uploadBoms } from "../model/BomUploader";
import type { BomRow, BomGroup, RowValidationIssue, UploadResult } from "../model/types";

/**
 * @namespace com.bommaintain.app.controller
 */
export default class Main extends BaseController {
	private _rows: BomRow[] = [];
	private _groups: BomGroup[] = [];
	private _issues: RowValidationIssue[] = [];

	public onInit(): void {
		this.getView()!.setModel(new JSONModel({ rows: [], results: [] }));
	}

	public onDownloadTemplate(): void {
		void downloadTemplate();
	}

	public async onFileChange(event: FileUploader$ChangeEvent): Promise<void> {
		const files = event.getParameter("files") as unknown as FileList;
		const file = files?.[0];
		const step1 = this.byId("step1") as WizardStep;
		const fileMsg = this.byId("fileValidationMsg") as MessageStrip;
		const rowCountText = this.byId("rowCountText") as Text;

		step1.setValidated(false);
		fileMsg.setVisible(false);
		rowCountText.setVisible(false);
		this._rows = [];
		this._groups = [];
		this._issues = [];

		if (!file) return;

		try {
			const rows = await parseWorkbook(file);
			const headerCols = rows.length > 0
				? (Object.keys(rows[0]) as (keyof BomRow)[]).filter(k => k !== "_rowNumber")
				: [];

			const fileResult = validateFile(file.name, headerCols as string[], rows.length);
			if (!fileResult.valid) {
				fileMsg.setText(fileResult.errors.join(" | "));
				fileMsg.setType("Error");
				fileMsg.setVisible(true);
				return;
			}

			this._rows = rows;
			this._groups = groupRows(rows);
			this._issues = validateRows(this._rows);

			rowCountText.setText(`${rows.length} row(s) loaded across ${this._groups.length} BOM(s)`);
			rowCountText.setVisible(true);
			step1.setValidated(true);

			(this.getView()!.getModel() as JSONModel).setProperty("/rows", this._rows);
		} catch (err) {
			fileMsg.setText(`Failed to parse file: ${(err as Error).message}`);
			fileMsg.setType("Error");
			fileMsg.setVisible(true);
		}
	}

	public onAfterStepActivate(event: Event): void {
		// stepActivate fires with index (1-based) parameter
		const index = (event as Event & { getParameter(n: string): unknown }).getParameter("index") as number;
		const wizard = this.byId("bomWizard") as Wizard;
		const steps = wizard.getSteps();
		const step = steps[index - 1]; // index is 1-based
		if (step.getId() === this.createId("step2")) {
			this._renderValidationState();
		}
		if (step.getId() === this.createId("step3")) {
			this._renderSubmitSummary();
		}
	}

	private _renderValidationState(): void {
		const issues = this._issues;
		const step2 = this.byId("step2") as WizardStep;
		const summaryMsg = this.byId("validationSummaryMsg") as MessageStrip;

		const errorCount = issues.filter(i => i.severity === "error").length;
		const warnCount = issues.filter(i => i.severity === "warning").length;

		if (errorCount > 0) {
			summaryMsg.setText(`${errorCount} error(s) found — fix before proceeding.${warnCount > 0 ? " " + warnCount + " warning(s)." : ""}`);
			summaryMsg.setType("Error");
			summaryMsg.setVisible(true);
			step2.setValidated(false);
		} else if (warnCount > 0) {
			summaryMsg.setText(`${warnCount} warning(s) found (field lengths). Submission is still allowed.`);
			summaryMsg.setType("Warning");
			summaryMsg.setVisible(true);
			step2.setValidated(true);
		} else {
			summaryMsg.setVisible(false);
			step2.setValidated(true);
		}

		// Build per-row issue map for highlight
		const issueMap = new Map<number, { highlight: string; text: string }>();
		for (const issue of issues) {
			const existing = issueMap.get(issue.rowNumber);
			const isError = issue.severity === "error";
			issueMap.set(issue.rowNumber, {
				highlight: existing?.highlight === "Error" || isError ? "Error" : "Warning",
				text: existing ? `${existing.text}; ${issue.message}` : issue.message
			});
		}

		const updatedRows = this._rows.map(r => ({
			...r,
			_highlight: issueMap.get(r._rowNumber)?.highlight ?? "None",
			_issueText: issueMap.get(r._rowNumber)?.text ?? ""
		}));
		(this.getView()!.getModel() as JSONModel).setProperty("/rows", updatedRows);
	}

	private _renderSubmitSummary(): void {
		const totalItems = this._groups.reduce((sum, g) => sum + g.items.length, 0);
		(this.byId("submitSummaryText") as Text).setText(
			`Ready to submit: ${this._groups.length} BOM(s), ${totalItems} item(s) total.`
		);
		(this.byId("submitBtn") as Button).setEnabled(true);
		(this.byId("resultsTable") as Table).setVisible(false);
		(this.byId("resultsSummaryMsg") as MessageStrip).setVisible(false);
		(this.getView()!.getModel() as JSONModel).setProperty("/results", []);
	}

	public async onSubmit(): Promise<void> {
		const submitBtn = this.byId("submitBtn") as Button;
		const busyIndicator = this.byId("submitBusy") as BusyIndicator;
		const resultsTable = this.byId("resultsTable") as Table;
		const resultsSummaryMsg = this.byId("resultsSummaryMsg") as MessageStrip;

		submitBtn.setEnabled(false);
		busyIndicator.setVisible(true);
		resultsTable.setVisible(false);
		resultsSummaryMsg.setVisible(false);

		try {
			const results: UploadResult[] = await uploadBoms(this._groups);
			this._renderResults(results);
		} catch (err) {
			MessageBox.error(`Upload failed: ${(err as Error).message}`);
			submitBtn.setEnabled(true);
		} finally {
			busyIndicator.setVisible(false);
		}
	}

	private _renderResults(results: UploadResult[]): void {
		const successCount = results.filter(r => r.success).length;
		const failCount = results.length - successCount;

		const resultsSummaryMsg = this.byId("resultsSummaryMsg") as MessageStrip;
		resultsSummaryMsg.setText(`${results.length} BOM(s) processed — ${successCount} succeeded, ${failCount} failed.`);
		resultsSummaryMsg.setType(failCount > 0 ? "Error" : "Success");
		resultsSummaryMsg.setVisible(true);

		const rows = results.map((r: UploadResult) => ({
			rowRange: `${r.group.rowNumbers[0]}–${r.group.rowNumbers[r.group.rowNumbers.length - 1]}`,
			technicalObject: r.group.header.TechnicalObject,
			plant: r.group.header.Plant,
			statusText: r.success ? "Success" : "Error",
			statusState: r.success ? "Success" : "Error",
			message: r.message
		}));
		(this.getView()!.getModel() as JSONModel).setProperty("/results", rows);
		(this.byId("resultsTable") as Table).setVisible(true);
	}

	public onStartOver(): void {
		this._rows = [];
		this._groups = [];
		this._issues = [];
		(this.getView()!.getModel() as JSONModel).setData({ rows: [], results: [] });

		const wizard = this.byId("bomWizard") as Wizard;
		const step1 = this.byId("step1") as WizardStep;
		wizard.discardProgress(step1, false);
		step1.setValidated(false);

		(this.byId("fileValidationMsg") as MessageStrip).setVisible(false);
		(this.byId("rowCountText") as Text).setVisible(false);
	}

	public onWizardComplete(): void {
		this.onStartOver();
	}
}
