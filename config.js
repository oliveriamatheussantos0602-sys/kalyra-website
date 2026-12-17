// Public site configuration (safe to expose — nothing secret goes here).
// The API address is NOT configured here: the browser always calls this same site
// (/auth/* and /api/*) and the Cloudflare Pages Functions in /functions forward those
// calls to the bot's API on InjectCloud. Set KALYRA_API_ORIGIN in the Pages dashboard.
window.KALYRA = {
  // Discord Developer Portal > General Information > Application ID
  clientId: '1582769699408580630',
  // Minimum permissions KALYRA needs (not Administrator).
  permissions: '1099780189206',
  // Optional links — leave '' to hide them from the footer.
  docsUrl: '',
  supportUrl: '',
};
