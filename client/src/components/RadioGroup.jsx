export function RadioGroup({ legend, name, options, value, onChange }) {
    return (
        <fieldset className="radio-group">
            <legend>{legend}</legend>
            <div className="radio-options">
                {options.map((opt) => (
                    <label key={String(opt.value)} className="radio-option">
                        <input
                            type="radio"
                            name={name}
                            value={opt.value}
                            checked={String(value) === String(opt.value)}
                            onChange={(e) => onChange(e.target.value)}
                        />
                        <span>{opt.label}</span>
                    </label>
                ))}
            </div>
        </fieldset>
    );
}
