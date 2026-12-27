/* Meowkit config — the only file you edit to change hosts or links. */
window.MEOWKIT = {
  // Tip jar. Paste any Razorpay payment page, Buy Me a Coffee, Ko-fi or UPI link.
  // Leave "" and the buttons still render, pointing at support.html, which explains
  // the options and stays usable with no link set.
  support: {
    url: '',
    label: 'Buy me a coffee',
    note: ''
  },

  // Live counts. One data layer (assets/js/counts.js), one adapter picked here.
  // mode "kvdb": a free hosted key-value store, no account needed, good for launch.
  // mode "rest": your own tiny API — GET {base}/counts, POST {base}/counts/{id}/{like|download|pack}
  // Swapping host or database later is this block plus, at most, one adapter function.
  counts: {
    mode: 'kvdb',
    base: 'https://kvdb.io/NU3b6ErW1abjnQP3Y1kW63',
    pollSeconds: 12
  }
};
