const TOKEN_KEY = 'brewbeans_token';

export function getStoredToken() {
    return sessionStorage.getItem(TOKEN_KEY) || '';
}

export function setStoredToken(token) {
    if (token) {
        sessionStorage.setItem(TOKEN_KEY, token);
    } else {
        sessionStorage.removeItem(TOKEN_KEY);
    }
}

export async function apiFetch(path, options = {}) {
    const token = getStoredToken();
    const headers = {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
    };

    const res = await fetch(`/api/v1${path}`, {
        ...options,
        headers,
    });

    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
        const message = payload.error || `Request failed (${res.status})`;
        const err = new Error(message);
        err.status = res.status;
        err.oraCode = payload.oraCode;
        throw err;
    }

    return payload;
}
