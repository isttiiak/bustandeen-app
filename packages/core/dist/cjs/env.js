"use strict";
// What core needs from its host. Core itself touches no browser, no React and no phone API: the website binds
// localStorage and i18next here, the native app binds its own storage and i18n (docs 08 section 3 of the app).
Object.defineProperty(exports, "__esModule", { value: true });
exports.configureCore = configureCore;
exports.coreEnv = coreEnv;
exports.resetCoreForTests = resetCoreForTests;
let current = null;
/** Called once by the host before any core function that needs the environment. */
function configureCore(env) {
    current = env;
}
/** The host's environment. Throws when there is none: a silent default could give a wrong prayer day. */
function coreEnv() {
    if (!current)
        throw new Error('@bustandeen/core is used before configureCore()');
    return current;
}
/** Test hook: back to the unconfigured state. */
function resetCoreForTests() {
    current = null;
}
