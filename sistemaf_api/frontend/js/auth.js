const Auth = (() => {
    const KEY = 'sistemaf_auth';

    function read() {
        try {
            return JSON.parse(sessionStorage.getItem(KEY)) || null;
        } catch (e) {
            return null;
        }
    }

    let session = read();

    const isLoggedIn = () => !!(session && session.token);
    const getToken = () => (session ? session.token : null);
    const getRol = () => (session ? session.rol : null);
    const getUser = () => (session ? session.nombreu : null);

    function logout() {
        try { sessionStorage.removeItem(KEY); } catch (e) { /* noop */ }
        window.location.href = 'login.html';
    }

    function applyUI() {
        document.body.dataset.rol = getRol() || '';
        const name = document.querySelector('.user-name');
        if (name) name.textContent = `${getUser()} · ${getRol()}`;
    }

    function init(onLogin) {
        if (!isLoggedIn()) {
            window.location.href = 'login.html';
            return;
        }
        document.getElementById('btn-logout').addEventListener('click', logout);
        applyUI();
        onLogin();
    }

    return { init, logout, getToken, getRol, getUser, isLoggedIn };
})();
