(() => {
  const L = 'en-US';
  const wrap = (C) => { const W = function (locales, options) { return new C(locales ?? L, options); }; W.prototype = C.prototype; W.supportedLocalesOf = C.supportedLocalesOf.bind(C); return W; };
  Intl.DateTimeFormat = wrap(Intl.DateTimeFormat);
  Intl.NumberFormat = wrap(Intl.NumberFormat);
  for (const [proto, names] of [[Date.prototype, ['toLocaleDateString', 'toLocaleString', 'toLocaleTimeString']], [Number.prototype, ['toLocaleString']]]) {
    for (const name of names) { const f = proto[name]; proto[name] = function (locales, options) { return f.call(this, locales ?? L, options); }; }
  }
})();
