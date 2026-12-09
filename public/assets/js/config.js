/*
 * Site configuration — the ONLY file to edit to turn on analytics and ads.
 * Empty values are safe: the matching feature stays off (ad slots hide themselves).
 *
 *  analytics.gtmId -> "GTM-XXXXXXX" (Tag Manager container, GA4 configured inside it), or
 *  analytics.ga4Id -> "G-XXXXXXXXXX" (GA4 > Admin > Data streams) to load GA4 directly. GTM wins if both are set.
 *  ads.client      -> "ca-pub-XXXXXXXXXXXXXXXX" (also in <meta name="google-adsense-account"> and ads.txt)
 *  ads.slots.*     -> numeric ad-unit IDs (AdSense > Ads > By ad unit); keys match data-ad="..." in HTML
 *  consent.mode    -> 'google-cmp' once AdSense > Privacy & messaging > European regulations message is published
 */
window.SITE_CONFIG = {
  siteName: 'ClashLabs',
  siteUrl: 'https://clashlabs.io/', // share links always point at the live site

  analytics: { gtmId: 'GTM-KGB6ZS26', ga4Id: '' },

  ads: {
    enabled: true,
    client: '',
    autoAds: false,
    slots: {
      inFeed: '',
      footer: '',
      result: ''
    }
  },

  consent: {
    mode: 'builtin', // 'builtin' | 'google-cmp' | 'none'
    bannerEverywhere: false
  }
};
