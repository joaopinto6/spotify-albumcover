// Logs in with Spotify directly from the browser (Authorization Code with PKCE), so there is no server
// and no secret. This address must be listed under Redirect URIs in the Spotify developer dashboard.
const CLIENT_ID = '2f1d4f93c0e244018c25561d9b77ecef';
const REDIRECT = `${location.origin}/`;
const SCOPE = 'user-read-currently-playing';
const EVERY = 5000;

const $ = (id) => document.getElementById(id);
const base64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = () => base64(crypto.getRandomValues(new Uint8Array(48)));

let token = null; // { access, expires }

async function login() {
    const verifier = random(), state = random();
    sessionStorage.setItem('verifier', verifier);
    sessionStorage.setItem('state', state);
    const challenge = base64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
    location.assign(`https://accounts.spotify.com/authorize?${new URLSearchParams({
        client_id: CLIENT_ID, response_type: 'code', redirect_uri: REDIRECT, scope: SCOPE, state,
        code_challenge_method: 'S256', code_challenge: challenge,
    })}`);
}

async function getToken(details) {
    const response = await fetch('https://accounts.spotify.com/api/token', { method: 'POST', body: new URLSearchParams({ client_id: CLIENT_ID, ...details }) });
    if (!response.ok) throw Object.assign(new Error(`Spotify ${response.status}`), { refused: response.status < 500 && response.status !== 429 });
    const data = await response.json();
    token = { access: data.access_token, expires: Date.now() + (data.expires_in - 60) * 1000 };
    if (data.refresh_token) localStorage.setItem('refresh', data.refresh_token); // Spotify gives a new one each time
}

function showLogin(message = '') {
    token = null;
    localStorage.removeItem('refresh');
    $('login').hidden = false;
    $('loggedin').hidden = true;
    $('message').textContent = message;
}

let shown = null;
async function showSong() {
    if (Date.now() > token.expires) await getToken({ grant_type: 'refresh_token', refresh_token: localStorage.getItem('refresh') });
    const response = await fetch('https://api.spotify.com/v1/me/player/currently-playing?additional_types=track,episode', { headers: { Authorization: `Bearer ${token.access}` } });
    if (response.status === 401) { token.expires = 0; return; } // renewed on the next turn
    if (response.status === 403) throw Object.assign(new Error('Not allowed'), { refused: true });
    if (!response.ok) return;
    const item = response.status === 204 ? null : (await response.json()).item;
    if (!item) {
        if (!shown) $('title').textContent = 'Play something on Spotify';
        return;
    }
    if (item.id === shown) return;
    shown = item.id;

    const cover = $('album_cover');
    $('title').textContent = item.name;
    $('artist').textContent = item.artists ? item.artists.map((artist) => artist.name).join(', ') : item.show.name;
    const image = (item.album ?? item).images[0]?.url;
    cover.hidden = !image;
    if (!image) return;
    cover.src = image;
    const colour = await new FastAverageColor().getColorAsync(image);
    document.body.style.backgroundColor = colour.rgba;
    document.body.style.color = colour.isDark ? '#fff' : '#000';
    cover.style.boxShadow = `${colour.isDark ? '#fff' : '#000'} 0 22px 70px 4px`;
}

async function keepShowing() {
    $('login').hidden = true;
    $('loggedin').hidden = false;
    for (;;) {
        try {
            await showSong();
        } catch (error) {
            if (error.refused) { showLogin('Spotify ended the session. Log in again.'); return; }
            console.error(error); // the connection dropped: keep the last cover and try again
        }
        await new Promise((resolve) => setTimeout(resolve, EVERY));
    }
}

async function start() {
    $('login-button').addEventListener('click', login);
    const answer = new URLSearchParams(location.search);
    const verifier = sessionStorage.getItem('verifier'), state = sessionStorage.getItem('state');
    history.replaceState(null, '', location.pathname);
    sessionStorage.clear();
    try {
        if (answer.has('code') && state && answer.get('state') === state) {
            await getToken({ grant_type: 'authorization_code', code: answer.get('code'), redirect_uri: REDIRECT, code_verifier: verifier });
        } else if (localStorage.getItem('refresh')) {
            await getToken({ grant_type: 'refresh_token', refresh_token: localStorage.getItem('refresh') });
        } else {
            showLogin(answer.has('error') ? 'The login was cancelled.' : '');
            return;
        }
    } catch (error) {
        console.error(error);
        if (error.refused) { showLogin('The login didn’t work. Try again.'); return; }
        $('message').textContent = 'Spotify can’t be reached. Reload the page to try again.';
        $('login').hidden = false;
        return;
    }
    keepShowing();
}
start();
