/* IDEA LAB Education — resolve browser-local datetime values without DST ambiguity. */
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.IDEALAB_LOCAL_TIME = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  function formatLocal(date) {
    const pad = (value) => String(value).padStart(2, "0");
    return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" +
      pad(date.getDate()) + "T" + pad(date.getHours()) + ":" + pad(date.getMinutes());
  }

  function resolve(value) {
    if (typeof value !== "string" || !/^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}$/.test(value)) {
      return {ok:false,reason:"invalid"};
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime()) || formatLocal(date) !== value) {
      return {ok:false,reason:"nonexistent"};
    }

    // datetime-local has no offset field. Search nearby instants for a second
    // match so fall-back DST times cannot silently select the browser's default.
    let matches = 0;
    const center = date.getTime();
    for (let minute = -180; minute <= 180; minute += 1) {
      if (formatLocal(new Date(center + minute * 60000)) === value) matches += 1;
      if (matches > 1) return {ok:false,reason:"ambiguous"};
    }
    return {ok:true,date};
  }

  return Object.freeze({resolve});
});
