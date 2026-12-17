# Spotify album cover

Fills a spare screen with the cover of whatever you're playing on Spotify, on a background of matching colour.

**https://spotify-albumcover.netlify.app**

There is no server: the page in `client/` logs in with Spotify itself, using [PKCE](https://developer.spotify.com/documentation/web-api/tutorials/code-pkce-flow), and checks for a new song every five seconds. It stays logged in after a reload.

To run your own copy, create an app in the [Spotify dashboard](https://developer.spotify.com/dashboard), put its client ID at the top of `client/app.js`, and add your address, with the final slash, to its Redirect URIs.
