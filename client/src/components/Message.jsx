export function Message({ type = 'info', text, onDismiss }) {
    if (!text) {
        return null;
    }

    const role = type === 'error' ? 'alert' : 'status';
    const className = `message message-${type}`;

    return (
        <div className={className} role={role}>
            <span>{text}</span>
            {onDismiss && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={onDismiss}>
                    Dismiss
                </button>
            )}
        </div>
    );
}
