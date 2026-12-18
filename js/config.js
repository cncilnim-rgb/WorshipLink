/* WorshipLink settings for your church.
   Left empty, WorshipLink works as it is: the desktop app keeps its library on the computer (Offline mode), or the
   library is kept on this website on Cloudflare (Settings → Library → Set up syncing… → Cloudflare): no Google, no
   secret. Fill in the three Google values only for syncing through Google Drive instead (the desktop app's Set up
   syncing… → Google Drive fills them in for you) — see "WorshipLink Setup Guide". */
window.CM_CONFIG = Object.assign({
  /* Google sign-in on the website (phones, tablets, laptops): the client ID of the "Web application" OAuth client
     from your Google Cloud project. Ends with .apps.googleusercontent.com. Setup Guide, step 2. */
  googleClientId: '',

  /* Google sign-in in the desktop app: the client ID and client secret of the "Desktop app" OAuth client from the
     SAME Google Cloud project. The desktop apps read these two from this file on your website by themselves, once
     each computer has been given the website's address (Settings → Library). Google treats a desktop app's client
     secret as not secret, so it is fine to have it here. Setup Guide, step 3. */
  googleDesktopClientId: '',
  googleDesktopClientSecret: '',

  /* The desktop app download (optional). Left empty, the website's "Desktop app" button downloads from WorshipLink's
     own releases on GitHub (github.com/cncilnim-rgb/WorshipLink), where the desktop apps also take their updates.
     Only to send people somewhere else:
     - a GitHub repository, e.g. 'https://github.com/your-church/worshiplink': each computer then downloads its own
       file (Windows, Mac or Linux) straight from the GitHub release named after the website's version (v0.0.1), or
     - a Google Drive folder holding the desktop app files, shared as "Anyone with the link": the button opens it and
       names the file each computer needs.
     Setup Guide, step 4. */
  desktopLink: 'https://github.com/cncilnim-rgb/WorshipLink',

  /* Phone remote, TV screens and the lower third over the internet: the service that introduces the devices to
     each other (the slides then go straight between them). On the church Wi-Fi the desktop app needs none of this.
     null = the free public PeerJS server. To run your own, e.g.
     { host: 'peer.example.org', port: 443, path: '/', secure: true } */
  peer: null
}, window.CM_CONFIG || {});
