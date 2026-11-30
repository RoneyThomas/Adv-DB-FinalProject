import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function Navbar() {
    const { user, isStaff, logout, basketId } = useAuth();
    const navigate = useNavigate();
    const headerRef = useRef(null);
    const innerRef = useRef(null);
    const menuRef = useRef(null);

    const [isWide, setIsWide] = useState(true);
    const [measuring, setMeasuring] = useState(false);

    const links = [
        { to: '/', label: 'Catalog', end: true },
        { to: '/basket', label: basketId ? `Basket (#${basketId})` : 'Basket' },
        { to: '/checkout', label: 'Checkout' },
        { to: '/tracking', label: 'Track Order' },
        { to: '/reports', label: 'Reports' },
        ...(isStaff
            ? [
                  { to: '/admin/products', label: 'Admin Products' },
                  { to: '/shipping', label: 'Shipping' },
                  { to: '/inventory', label: 'Inventory & Audit' },
              ]
            : []),
    ];

    useLayoutEffect(() => {
        const inner = innerRef.current;
        const header = headerRef.current;
        const menu = menuRef.current;
        if (!inner || !header || !menu) {
            return undefined;
        }

        let lastMeasuredWidth = 0;

        const measure = () => {
            const headerWidth = header.clientWidth;
            // While collapsed, only remeasure when header grows to avoid resize thrash
            if (!header.classList.contains('is-wide') && headerWidth <= lastMeasuredWidth) {
                return;
            }
            lastMeasuredWidth = headerWidth;

            const wasOpen = menu.matches(':popover-open');
            setMeasuring(true);
            header.classList.add('is-wide');
            menu.removeAttribute('popover');

            const fitsInline = inner.scrollWidth <= inner.clientWidth;

            if (fitsInline) {
                setIsWide(true);
            } else {
                header.classList.remove('is-wide');
                menu.setAttribute('popover', 'auto');
                setIsWide(false);
                if (wasOpen && typeof menu.showPopover === 'function') {
                    try {
                        menu.showPopover();
                    } catch {
                        // ignore if already open
                    }
                }
            }

            requestAnimationFrame(() => setMeasuring(false));
        };

        measure();
        const ro = new ResizeObserver(measure);
        ro.observe(header);
        ro.observe(menu);
        return () => ro.disconnect();
    }, [user, isStaff, basketId]);

    useEffect(() => {
        const menu = menuRef.current;
        if (!menu) {
            return;
        }
        if (isWide) {
            menu.removeAttribute('popover');
        } else {
            menu.setAttribute('popover', 'auto');
        }
    }, [isWide]);

    const closeMenuOnMobile = () => {
        const menu = menuRef.current;
        if (!isWide && menu && typeof menu.hidePopover === 'function') {
            try {
                menu.hidePopover();
            } catch {
                // ignore
            }
        }
    };

    const handleLogout = async () => {
        await logout();
        navigate('/login');
    };

    return (
        <header
            ref={headerRef}
            className={`site-header${isWide ? ' is-wide' : ''}${measuring ? ' is-measuring' : ''}`}
        >
            <div ref={innerRef} className="header-inner">
                <NavLink className="site-logo" to="/">
                    <span className="site-logo-badge" aria-hidden="true">
                        BB
                    </span>
                    <span>Brewbean&apos;s Coffee</span>
                </NavLink>

                <nav className="site-nav" aria-label="Primary">
                    <button
                        className="menu-button"
                        type="button"
                        {...{
                            popovertarget: 'site-menu',
                            popovertargetaction: 'toggle',
                        }}
                        aria-controls="site-menu"
                    >
                        Menu
                    </button>

                    <ul id="site-menu" ref={menuRef} className="site-menu">
                        {links.map((link) => (
                            <li key={link.to}>
                                <NavLink
                                    to={link.to}
                                    end={link.end}
                                    onClick={closeMenuOnMobile}
                                >
                                    {link.label}
                                </NavLink>
                            </li>
                        ))}
                    </ul>

                    {user ? (
                        <div className="user-pill">
                            <span>{user.USERNAME || user.username}</span>
                            <span className="role-chip">{isStaff ? 'staff' : 'shopper'}</span>
                            <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={handleLogout}
                            >
                                Logout
                            </button>
                        </div>
                    ) : (
                        <NavLink className="btn btn-secondary btn-sm" to="/login">
                            Login
                        </NavLink>
                    )}
                </nav>
            </div>
        </header>
    );
}
