import { createContext, useContext, useEffect, useState } from 'react';
import { apiFetch, getStoredToken, setStoredToken } from '../api';

const AuthContext = createContext(null);
const USER_KEY = 'brewbeans_user';
const BASKET_KEY = 'brewbeans_basket_id';

export function AuthProvider({ children }) {
    const [user, setUser] = useState(() => {
        try {
            const raw = sessionStorage.getItem(USER_KEY);
            return raw ? JSON.parse(raw) : null;
        } catch {
            return null;
        }
    });

    const [basketId, setBasketIdState] = useState(() => {
        return sessionStorage.getItem(BASKET_KEY) || '14';
    });

    const setBasketId = (id) => {
        const val = id ? String(id) : '';
        setBasketIdState(val);
        if (val) {
            sessionStorage.setItem(BASKET_KEY, val);
        } else {
            sessionStorage.removeItem(BASKET_KEY);
        }
    };

    useEffect(() => {
        if (!getStoredToken()) {
            return;
        }
        apiFetch('/auth/me')
            .then((res) => {
                if (res.data) {
                    setUser(res.data);
                    sessionStorage.setItem(USER_KEY, JSON.stringify(res.data));
                } else {
                    setUser(null);
                    setStoredToken('');
                    sessionStorage.removeItem(USER_KEY);
                }
            })
            .catch(() => {});
    }, []);

    const login = async (username, password) => {
        const res = await apiFetch('/auth/login', {
            method: 'POST',
            body: JSON.stringify({ username, password }),
        });
        setStoredToken(res.token);
        setUser(res.data);
        sessionStorage.setItem(USER_KEY, JSON.stringify(res.data));
        return res.data;
    };

    const logout = async () => {
        await apiFetch('/auth/logout', { method: 'POST' }).catch(() => {});
        setStoredToken('');
        setUser(null);
        sessionStorage.removeItem(USER_KEY);
    };

    const isStaff = user?.role === 'staff' || user?.ROLE === 'staff';

    return (
        <AuthContext.Provider value={{ user, isStaff, login, logout, basketId, setBasketId }}>
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const ctx = useContext(AuthContext);
    if (!ctx) {
        throw new Error('useAuth must be used inside AuthProvider');
    }
    return ctx;
}
