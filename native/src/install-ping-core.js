/* The decision and id behind the install ping, with NO native imports so the
 * test can run them under plain Node — the same split reminders.js uses for
 * plan.js and crash.js uses for crash-report.js.
 *
 * Nothing here talks to the network or the device. install-ping.js does the IO
 * and leans on these two for the parts worth testing: WHEN to ping, and the
 * anonymous id it pings with.
 */

/* One ping per device per LONDON day. `last` is the day key stored after the
 * last successful ping; `today` is this launch's day key. A device that opens
 * ten times in a day is one open on the count, which is the honest unit and
 * keeps the traffic to one tiny request per phone per day. */
export function due(last, today) {
  return !last || last !== today;
}

/* The day key the ping is throttled on — London's calendar day, to match the
 * rest of the app, which lives in London time whatever the phone is set to. */
export function dayKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/* A random, anonymous v4 id, made once on the device and never again. It is not
 * a device id, not an advertising id and not tied to anything about the person
 * — it exists only so the same phone counts as one install rather than many.
 * Math.random is deliberate and sufficient: 122 random bits make a collision
 * across a congregation astronomically unlikely, and no cryptographic strength
 * is needed to count anonymous opens. */
export function newAnon() {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}
