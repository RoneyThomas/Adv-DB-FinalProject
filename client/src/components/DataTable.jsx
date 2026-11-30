import { useId } from 'react';

function formatCellValue(val) {
    if (val === null || val === undefined) {
        return '—';
    }
    if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(val)) {
        return val.slice(0, 10);
    }
    return String(val);
}

/**
 * Semantic, keyboard-scrollable, container-responsive data table driven
 * directly by Oracle REF CURSOR column metadata and row arrays.
 */
export function DataTable({
    caption,
    columns,
    rows,
    emptyText = 'No rows returned.',
    renderActions,
}) {
    const captionId = useId();
    const resolvedColumns =
        columns && columns.length > 0
            ? columns
            : rows && rows.length > 0
              ? Object.keys(rows[0])
              : [];

    if (!rows || rows.length === 0) {
        return (
            <div className="card" style={{ padding: '0.9rem 1rem' }}>
                <strong>{caption}:</strong> <span className="subtitle">{emptyText}</span>
            </div>
        );
    }

    const firstCol = resolvedColumns[0];
    const otherCols = resolvedColumns.slice(1);

    return (
        <div
            tabIndex={0}
            role="region"
            aria-labelledby={captionId}
            className="table-wrapper"
        >
            <table className="data-table">
                <caption id={captionId}>{caption}</caption>
                <thead>
                    <tr>
                        <th scope="col">{firstCol}</th>
                        {otherCols.map((col) => (
                            <th key={col} scope="col">
                                {col}
                            </th>
                        ))}
                        {renderActions && <th scope="col">Actions</th>}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row, idx) => (
                        <tr key={idx}>
                            <th scope="row">{formatCellValue(row[firstCol])}</th>
                            {otherCols.map((col) => (
                                <td
                                    key={col}
                                    style={{ '--cell-label': JSON.stringify(col) }}
                                >
                                    {formatCellValue(row[col])}
                                </td>
                            ))}
                            {renderActions && (
                                <td style={{ '--cell-label': '"Actions"' }}>
                                    {renderActions(row)}
                                </td>
                            )}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
