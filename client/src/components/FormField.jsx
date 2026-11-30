import { useId, useState } from 'react';

/**
 * Accessible form field implementing after-interaction validation:
 * hints sit above the input, errors stay hidden until blur or submit,
 * and aria-invalid / aria-describedby track the committed validity state.
 */
export function FormField({
    label,
    hint,
    errorText = 'Please enter a valid value.',
    as = 'input',
    children,
    ...inputProps
}) {
    const generatedId = useId();
    const id = inputProps.id || generatedId;
    const hintId = hint ? `${id}-hint` : null;
    const errorId = `${id}-error`;

    const [interacted, setInteracted] = useState(false);
    const [invalid, setInvalid] = useState(false);

    const evaluateValidity = (el) => {
        if (!el?.checkValidity) {
            return;
        }
        const ok = el.validity.valid;
        setInvalid(!ok);
    };

    const handleBlur = (e) => {
        setInteracted(true);
        evaluateValidity(e.target);
        inputProps.onBlur?.(e);
    };

    const handleInvalid = (e) => {
        setInteracted(true);
        setInvalid(true);
        inputProps.onInvalid?.(e);
    };

    const handleChange = (e) => {
        if (interacted) {
            evaluateValidity(e.target);
        }
        inputProps.onChange?.(e);
    };

    const describedBy = [hintId, interacted && invalid ? errorId : null]
        .filter(Boolean)
        .join(' ') || undefined;

    const fallbackClass =
        interacted && !CSS.supports?.('selector(:user-invalid)')
            ? invalid
                ? 'user-invalid-fallback'
                : 'user-valid-fallback'
            : '';

    const sharedProps = {
        ...inputProps,
        id,
        className: [inputProps.className, fallbackClass].filter(Boolean).join(' ') || undefined,
        'aria-invalid': interacted && invalid ? 'true' : 'false',
        'aria-describedby': describedBy,
        'data-error': errorId,
        onBlur: handleBlur,
        onInvalid: handleInvalid,
        onChange: handleChange,
    };

    return (
        <div className="field">
            <label htmlFor={id}>{label}</label>
            {hint && (
                <span id={hintId} className="hint">
                    {hint}
                </span>
            )}
            {as === 'textarea' ? (
                <textarea {...sharedProps} />
            ) : as === 'select' ? (
                <select {...sharedProps}>{children}</select>
            ) : (
                <input {...sharedProps} />
            )}
            <div id={errorId} className="error-msg">
                <span role="img" aria-label="Error">
                    ⚠
                </span>{' '}
                {errorText}
            </div>
        </div>
    );
}
