import type {SuiteConfiguration} from "sap/ui/test/starter/config";
export default {
	name: "QUnit test suite for the UI5 Application: com.bommaintain.app",
	defaults: {
		page: "ui5://test-resources/com/bommaintain/app/Test.qunit.html?testsuite={suite}&test={name}",
		qunit: {
			version: 2
		},
		sinon: {
			version: 4
		},
		ui5: {
			language: "EN",
			theme: "sap_horizon"
		},
		coverage: {
			only: ["com/bommaintain/app/"],
			never: ["test-resources/com/bommaintain/app/"]
		},
		loader: {
			paths: {
				"com/bommaintain/app": "../"
			}
		}
	},
	tests: {
		"unit/unitTests": {
			title: "Unit tests for com.bommaintain.app"
		},
		"integration/opaTests": {
			title: "Integration tests for com.bommaintain.app"
		}
	}
} satisfies SuiteConfiguration;
