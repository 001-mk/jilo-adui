// Social media icons an admin can pick for a Contact page link. The same file is in
// frontend/src/lib/socialIcons.ts: keep the two copies identical (keys are saved in settings).
import type { IconType } from "react-icons";
import {
  FaAirbnb, FaAmazon, FaAppStoreIos, FaApple, FaBandcamp, FaBehance, FaBilibili, FaBlog, FaBlogger, FaBluesky, FaCodepen, FaDeezer, FaDeviantart, FaDev, FaDiscord,
  FaDribbble, FaEbay, FaEnvelope, FaEtsy, FaFacebookF, FaFacebookMessenger, FaFigma, FaFlickr, FaFlipboard, FaGithub, FaGitlab, FaGlobe, FaGoodreads, FaGoogle,
  FaGooglePay, FaGooglePlay, FaHashtag, FaImdb, FaInstagram, FaKickstarterK, FaLastfm, FaLine, FaLink, FaLinkedinIn, FaLocationDot, FaMastodon, FaMedium, FaMeetup,
  FaMeta, FaMixcloud, FaPatreon, FaPaypal, FaPhone, FaPinterestP, FaPodcast, FaProductHunt, FaQq, FaQuora, FaReddit, FaRss, FaShopify, FaSignalMessenger, FaSkype,
  FaSlack, FaSnapchat, FaSoundcloud, FaSpotify, FaStackOverflow, FaSteam, FaStore, FaTelegram, FaThreads, FaTiktok, FaTrello, FaTumblr, FaTwitch, FaTwitter, FaUnsplash,
  FaUpwork, FaViber, FaVimeoV, FaVk, FaWeibo, FaWeixin, FaWhatsapp, FaWikipediaW, FaWix, FaWordpress, FaXTwitter, FaXing, FaYelp, FaYoutube, FaZhihu,
} from "react-icons/fa6";
import {
  SiApplemusic, SiApplepodcasts, SiAudible, SiBigbasket, SiCashapp, SiClubhouse, SiDailymotion, SiDoordash, SiGooglemaps, SiInstacart, SiKakaotalk, SiKick, SiLetterboxd,
  SiLinktree, SiPaytm, SiPhonepe, SiPocketcasts, SiRumble, SiStrava, SiSubstack, SiSwiggy, SiTidal, SiTripadvisor, SiUbereats, SiVenmo, SiWattpad, SiXiaohongshu,
  SiYoutubemusic, SiZoom, SiZomato,
} from "react-icons/si";

export interface SocialIconDef { key: string; name: string; group: SocialIconGroup; icon: IconType; hosts?: string[] }
export type SocialIconGroup = "Social" | "Messaging" | "Video & music" | "Shopping & payments" | "Food & local" | "Creative & tech" | "General";
export const SOCIAL_ICON_GROUPS: SocialIconGroup[] = ["Social", "Messaging", "Video & music", "Shopping & payments", "Food & local", "Creative & tech", "General"];

export const SOCIAL_ICONS: SocialIconDef[] = [
  // Social
  { key: "instagram", name: "Instagram", group: "Social", icon: FaInstagram, hosts: ["instagram.com", "instagr.am"] },
  { key: "facebook", name: "Facebook", group: "Social", icon: FaFacebookF, hosts: ["facebook.com", "fb.com", "fb.me"] },
  { key: "x", name: "X", group: "Social", icon: FaXTwitter, hosts: ["x.com"] },
  { key: "twitter", name: "Twitter", group: "Social", icon: FaTwitter, hosts: ["twitter.com"] },
  { key: "linkedin", name: "LinkedIn", group: "Social", icon: FaLinkedinIn, hosts: ["linkedin.com"] },
  { key: "pinterest", name: "Pinterest", group: "Social", icon: FaPinterestP, hosts: ["pinterest.com", "pinterest.in", "pin.it"] },
  { key: "threads", name: "Threads", group: "Social", icon: FaThreads, hosts: ["threads.net", "threads.com"] },
  { key: "tiktok", name: "TikTok", group: "Social", icon: FaTiktok, hosts: ["tiktok.com"] },
  { key: "snapchat", name: "Snapchat", group: "Social", icon: FaSnapchat, hosts: ["snapchat.com"] },
  { key: "reddit", name: "Reddit", group: "Social", icon: FaReddit, hosts: ["reddit.com"] },
  { key: "tumblr", name: "Tumblr", group: "Social", icon: FaTumblr, hosts: ["tumblr.com"] },
  { key: "quora", name: "Quora", group: "Social", icon: FaQuora, hosts: ["quora.com"] },
  { key: "bluesky", name: "Bluesky", group: "Social", icon: FaBluesky, hosts: ["bsky.app"] },
  { key: "mastodon", name: "Mastodon", group: "Social", icon: FaMastodon },
  { key: "meta", name: "Meta", group: "Social", icon: FaMeta },
  { key: "vk", name: "VK", group: "Social", icon: FaVk, hosts: ["vk.com"] },
  { key: "weibo", name: "Weibo", group: "Social", icon: FaWeibo, hosts: ["weibo.com"] },
  { key: "xiaohongshu", name: "Xiaohongshu", group: "Social", icon: SiXiaohongshu, hosts: ["xiaohongshu.com"] },
  { key: "zhihu", name: "Zhihu", group: "Social", icon: FaZhihu, hosts: ["zhihu.com"] },
  { key: "xing", name: "Xing", group: "Social", icon: FaXing, hosts: ["xing.com"] },
  { key: "meetup", name: "Meetup", group: "Social", icon: FaMeetup, hosts: ["meetup.com"] },
  { key: "clubhouse", name: "Clubhouse", group: "Social", icon: SiClubhouse, hosts: ["clubhouse.com"] },
  { key: "goodreads", name: "Goodreads", group: "Social", icon: FaGoodreads, hosts: ["goodreads.com"] },
  { key: "letterboxd", name: "Letterboxd", group: "Social", icon: SiLetterboxd, hosts: ["letterboxd.com"] },
  { key: "strava", name: "Strava", group: "Social", icon: SiStrava, hosts: ["strava.com"] },
  { key: "linktree", name: "Linktree", group: "Social", icon: SiLinktree, hosts: ["linktr.ee"] },
  // Messaging
  { key: "whatsapp", name: "WhatsApp", group: "Messaging", icon: FaWhatsapp, hosts: ["wa.me", "whatsapp.com"] },
  { key: "telegram", name: "Telegram", group: "Messaging", icon: FaTelegram, hosts: ["t.me", "telegram.me", "telegram.org"] },
  { key: "messenger", name: "Messenger", group: "Messaging", icon: FaFacebookMessenger, hosts: ["m.me", "messenger.com"] },
  { key: "discord", name: "Discord", group: "Messaging", icon: FaDiscord, hosts: ["discord.gg", "discord.com"] },
  { key: "signal", name: "Signal", group: "Messaging", icon: FaSignalMessenger, hosts: ["signal.me", "signal.group"] },
  { key: "wechat", name: "WeChat", group: "Messaging", icon: FaWeixin, hosts: ["wechat.com", "weixin.qq.com"] },
  { key: "line", name: "LINE", group: "Messaging", icon: FaLine, hosts: ["line.me"] },
  { key: "viber", name: "Viber", group: "Messaging", icon: FaViber, hosts: ["viber.com"] },
  { key: "kakaotalk", name: "KakaoTalk", group: "Messaging", icon: SiKakaotalk, hosts: ["kakao.com"] },
  { key: "qq", name: "QQ", group: "Messaging", icon: FaQq, hosts: ["qq.com"] },
  { key: "skype", name: "Skype", group: "Messaging", icon: FaSkype, hosts: ["skype.com"] },
  { key: "slack", name: "Slack", group: "Messaging", icon: FaSlack, hosts: ["slack.com"] },
  { key: "zoom", name: "Zoom", group: "Messaging", icon: SiZoom, hosts: ["zoom.us"] },
  // Video & music
  { key: "youtube", name: "YouTube", group: "Video & music", icon: FaYoutube, hosts: ["youtube.com", "youtu.be"] },
  { key: "youtube-music", name: "YouTube Music", group: "Video & music", icon: SiYoutubemusic, hosts: ["music.youtube.com"] },
  { key: "vimeo", name: "Vimeo", group: "Video & music", icon: FaVimeoV, hosts: ["vimeo.com"] },
  { key: "twitch", name: "Twitch", group: "Video & music", icon: FaTwitch, hosts: ["twitch.tv"] },
  { key: "kick", name: "Kick", group: "Video & music", icon: SiKick, hosts: ["kick.com"] },
  { key: "rumble", name: "Rumble", group: "Video & music", icon: SiRumble, hosts: ["rumble.com"] },
  { key: "dailymotion", name: "Dailymotion", group: "Video & music", icon: SiDailymotion, hosts: ["dailymotion.com"] },
  { key: "bilibili", name: "Bilibili", group: "Video & music", icon: FaBilibili, hosts: ["bilibili.com"] },
  { key: "imdb", name: "IMDb", group: "Video & music", icon: FaImdb, hosts: ["imdb.com"] },
  { key: "spotify", name: "Spotify", group: "Video & music", icon: FaSpotify, hosts: ["spotify.com"] },
  { key: "apple-music", name: "Apple Music", group: "Video & music", icon: SiApplemusic, hosts: ["music.apple.com"] },
  { key: "apple-podcasts", name: "Apple Podcasts", group: "Video & music", icon: SiApplepodcasts, hosts: ["podcasts.apple.com"] },
  { key: "pocket-casts", name: "Pocket Casts", group: "Video & music", icon: SiPocketcasts, hosts: ["pca.st", "pocketcasts.com"] },
  { key: "podcast", name: "Podcast", group: "Video & music", icon: FaPodcast },
  { key: "soundcloud", name: "SoundCloud", group: "Video & music", icon: FaSoundcloud, hosts: ["soundcloud.com"] },
  { key: "deezer", name: "Deezer", group: "Video & music", icon: FaDeezer, hosts: ["deezer.com"] },
  { key: "tidal", name: "Tidal", group: "Video & music", icon: SiTidal, hosts: ["tidal.com"] },
  { key: "bandcamp", name: "Bandcamp", group: "Video & music", icon: FaBandcamp, hosts: ["bandcamp.com"] },
  { key: "mixcloud", name: "Mixcloud", group: "Video & music", icon: FaMixcloud, hosts: ["mixcloud.com"] },
  { key: "lastfm", name: "Last.fm", group: "Video & music", icon: FaLastfm, hosts: ["last.fm"] },
  { key: "audible", name: "Audible", group: "Video & music", icon: SiAudible, hosts: ["audible.com", "audible.in"] },
  { key: "steam", name: "Steam", group: "Video & music", icon: FaSteam, hosts: ["steampowered.com", "steamcommunity.com"] },
  // Shopping & payments
  { key: "amazon", name: "Amazon", group: "Shopping & payments", icon: FaAmazon, hosts: ["amazon.com", "amazon.in", "amzn.to"] },
  { key: "etsy", name: "Etsy", group: "Shopping & payments", icon: FaEtsy, hosts: ["etsy.com"] },
  { key: "ebay", name: "eBay", group: "Shopping & payments", icon: FaEbay, hosts: ["ebay.com", "ebay.in"] },
  { key: "shopify", name: "Shopify", group: "Shopping & payments", icon: FaShopify, hosts: ["myshopify.com"] },
  { key: "store", name: "Online store", group: "Shopping & payments", icon: FaStore },
  { key: "google-play", name: "Google Play", group: "Shopping & payments", icon: FaGooglePlay, hosts: ["play.google.com"] },
  { key: "app-store", name: "App Store", group: "Shopping & payments", icon: FaAppStoreIos, hosts: ["apps.apple.com"] },
  { key: "apple", name: "Apple", group: "Shopping & payments", icon: FaApple },
  { key: "paypal", name: "PayPal", group: "Shopping & payments", icon: FaPaypal, hosts: ["paypal.com", "paypal.me"] },
  { key: "google-pay", name: "Google Pay", group: "Shopping & payments", icon: FaGooglePay, hosts: ["pay.google.com"] },
  { key: "paytm", name: "Paytm", group: "Shopping & payments", icon: SiPaytm, hosts: ["paytm.com"] },
  { key: "phonepe", name: "PhonePe", group: "Shopping & payments", icon: SiPhonepe, hosts: ["phonepe.com"] },
  { key: "cashapp", name: "Cash App", group: "Shopping & payments", icon: SiCashapp, hosts: ["cash.app"] },
  { key: "venmo", name: "Venmo", group: "Shopping & payments", icon: SiVenmo, hosts: ["venmo.com"] },
  { key: "patreon", name: "Patreon", group: "Shopping & payments", icon: FaPatreon, hosts: ["patreon.com"] },
  { key: "kickstarter", name: "Kickstarter", group: "Shopping & payments", icon: FaKickstarterK, hosts: ["kickstarter.com"] },
  // Food & local
  { key: "zomato", name: "Zomato", group: "Food & local", icon: SiZomato, hosts: ["zomato.com"] },
  { key: "swiggy", name: "Swiggy", group: "Food & local", icon: SiSwiggy, hosts: ["swiggy.com"] },
  { key: "bigbasket", name: "BigBasket", group: "Food & local", icon: SiBigbasket, hosts: ["bigbasket.com"] },
  { key: "instacart", name: "Instacart", group: "Food & local", icon: SiInstacart, hosts: ["instacart.com"] },
  { key: "uber-eats", name: "Uber Eats", group: "Food & local", icon: SiUbereats, hosts: ["ubereats.com"] },
  { key: "doordash", name: "DoorDash", group: "Food & local", icon: SiDoordash, hosts: ["doordash.com"] },
  { key: "google-maps", name: "Google Maps", group: "Food & local", icon: SiGooglemaps, hosts: ["maps.google.com", "maps.app.goo.gl", "goo.gl"] },
  { key: "google", name: "Google", group: "Food & local", icon: FaGoogle, hosts: ["g.page", "google.com"] },
  { key: "yelp", name: "Yelp", group: "Food & local", icon: FaYelp, hosts: ["yelp.com"] },
  { key: "tripadvisor", name: "Tripadvisor", group: "Food & local", icon: SiTripadvisor, hosts: ["tripadvisor.com", "tripadvisor.in"] },
  { key: "airbnb", name: "Airbnb", group: "Food & local", icon: FaAirbnb, hosts: ["airbnb.com", "airbnb.co.in"] },
  { key: "location", name: "Location", group: "Food & local", icon: FaLocationDot },
  // Creative & tech
  { key: "behance", name: "Behance", group: "Creative & tech", icon: FaBehance, hosts: ["behance.net"] },
  { key: "dribbble", name: "Dribbble", group: "Creative & tech", icon: FaDribbble, hosts: ["dribbble.com"] },
  { key: "deviantart", name: "DeviantArt", group: "Creative & tech", icon: FaDeviantart, hosts: ["deviantart.com"] },
  { key: "flickr", name: "Flickr", group: "Creative & tech", icon: FaFlickr, hosts: ["flickr.com"] },
  { key: "unsplash", name: "Unsplash", group: "Creative & tech", icon: FaUnsplash, hosts: ["unsplash.com"] },
  { key: "figma", name: "Figma", group: "Creative & tech", icon: FaFigma, hosts: ["figma.com"] },
  { key: "codepen", name: "CodePen", group: "Creative & tech", icon: FaCodepen, hosts: ["codepen.io"] },
  { key: "github", name: "GitHub", group: "Creative & tech", icon: FaGithub, hosts: ["github.com"] },
  { key: "gitlab", name: "GitLab", group: "Creative & tech", icon: FaGitlab, hosts: ["gitlab.com"] },
  { key: "stack-overflow", name: "Stack Overflow", group: "Creative & tech", icon: FaStackOverflow, hosts: ["stackoverflow.com"] },
  { key: "dev", name: "DEV", group: "Creative & tech", icon: FaDev, hosts: ["dev.to"] },
  { key: "product-hunt", name: "Product Hunt", group: "Creative & tech", icon: FaProductHunt, hosts: ["producthunt.com"] },
  { key: "upwork", name: "Upwork", group: "Creative & tech", icon: FaUpwork, hosts: ["upwork.com"] },
  { key: "trello", name: "Trello", group: "Creative & tech", icon: FaTrello, hosts: ["trello.com"] },
  { key: "medium", name: "Medium", group: "Creative & tech", icon: FaMedium, hosts: ["medium.com"] },
  { key: "substack", name: "Substack", group: "Creative & tech", icon: SiSubstack, hosts: ["substack.com"] },
  { key: "wattpad", name: "Wattpad", group: "Creative & tech", icon: SiWattpad, hosts: ["wattpad.com"] },
  { key: "wordpress", name: "WordPress", group: "Creative & tech", icon: FaWordpress, hosts: ["wordpress.com"] },
  { key: "blogger", name: "Blogger", group: "Creative & tech", icon: FaBlogger, hosts: ["blogspot.com", "blogger.com"] },
  { key: "wix", name: "Wix", group: "Creative & tech", icon: FaWix, hosts: ["wixsite.com"] },
  { key: "flipboard", name: "Flipboard", group: "Creative & tech", icon: FaFlipboard, hosts: ["flipboard.com"] },
  { key: "wikipedia", name: "Wikipedia", group: "Creative & tech", icon: FaWikipediaW, hosts: ["wikipedia.org"] },
  // General
  { key: "website", name: "Website", group: "General", icon: FaGlobe },
  { key: "blog", name: "Blog", group: "General", icon: FaBlog },
  { key: "link", name: "Link", group: "General", icon: FaLink },
  { key: "email", name: "Email", group: "General", icon: FaEnvelope },
  { key: "phone", name: "Phone", group: "General", icon: FaPhone },
  { key: "rss", name: "RSS feed", group: "General", icon: FaRss },
  { key: "hashtag", name: "Hashtag", group: "General", icon: FaHashtag },
];

const BY_KEY = new Map(SOCIAL_ICONS.map((i) => [i.key, i]));
export const socialIconByKey = (key?: string | null) => (key ? BY_KEY.get(key) : undefined);

/** The icon that matches a link's address (most specific host wins), if any. */
export const socialIconForUrl = (url: string): SocialIconDef | undefined => {
  let host = "";
  try { host = new URL(url).hostname.toLowerCase().replace(/^www\./, ""); } catch { return undefined; }
  let best: SocialIconDef | undefined; let bestLen = 0;
  for (const i of SOCIAL_ICONS) for (const h of i.hosts ?? []) if ((host === h || host.endsWith(`.${h}`)) && h.length > bestLen) { best = i; bestLen = h.length; }
  return best;
};
