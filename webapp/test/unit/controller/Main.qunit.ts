import Main from "com/bommaintain/app/controller/Main.controller";

QUnit.module("Main controller");

QUnit.test("The Main controller has an onInit method", function (assert) {
	assert.strictEqual(typeof Main.prototype.onInit, "function");
});

QUnit.test("The Main controller has an onSubmit method", function (assert) {
	assert.strictEqual(typeof Main.prototype.onSubmit, "function");
});

QUnit.test("The Main controller has an onStartOver method", function (assert) {
	assert.strictEqual(typeof Main.prototype.onStartOver, "function");
});
