/* Only what the local native modules reach for off-device: an optional native
   module that is never present under Node, so the JS wrapper takes its no-op
   path. requireNativeModule throws, matching the real module's behaviour when
   a native module is missing. */
export function requireOptionalNativeModule() { return null; }
export function requireNativeModule() { throw new Error("native module not available under Node"); }
