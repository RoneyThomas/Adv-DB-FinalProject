import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api';
import { DynamicSelect } from '../components/DynamicSelect';
import { FormField } from '../components/FormField';
import { Message } from '../components/Message';
import { RadioGroup } from '../components/RadioGroup';

export function CatalogPage() {
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    // Dynamic search filters
    const [q, setQ] = useState('');
    const [departmentId, setDepartmentId] = useState('');
    const [maxPrice, setMaxPrice] = useState('');
    const [onSale, setOnSale] = useState('');
    const [sort, setSort] = useState('idProduct');
    const [customSort, setCustomSort] = useState('');
    const [evalDate, setEvalDate] = useState('');

    // Quick CK_SALE_SF tester
    const [saleProductId, setSaleProductId] = useState('6');
    const [saleDate, setSaleDate] = useState('2012-06-10');
    const [saleResult, setSaleResult] = useState(null);

    const loadProducts = async (overrides = {}) => {
        setLoading(true);
        setError('');
        try {
            const params = new URLSearchParams();
            const f = { q, departmentId, maxPrice, onSale, sort: customSort || sort, evalDate, ...overrides };
            if (f.q) params.set('q', f.q);
            if (f.departmentId) params.set('departmentId', f.departmentId);
            if (f.maxPrice) params.set('maxPrice', f.maxPrice);
            if (f.onSale) params.set('onSale', f.onSale);
            if (f.sort) params.set('sort', f.sort);
            if (f.evalDate) params.set('date', f.evalDate);

            const qs = params.toString();
            const res = await apiFetch(`/products${qs ? `?${qs}` : ''}`);
            setProducts(res.data || []);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadProducts();
    }, []);

    const handleSearch = (e) => {
        e.preventDefault();
        loadProducts();
    };

    const handleReset = () => {
        setQ('');
        setDepartmentId('');
        setMaxPrice('');
        setOnSale('');
        setSort('idProduct');
        setCustomSort('');
        setEvalDate('');
        loadProducts({
            q: '',
            departmentId: '',
            maxPrice: '',
            onSale: '',
            sort: 'idProduct',
            evalDate: '',
        });
    };

    const handleCheckSale = async (e) => {
        e.preventDefault();
        setError('');
        try {
            const qs = new URLSearchParams({ productId: saleProductId, date: saleDate });
            const res = await apiFetch(`/sale?${qs.toString()}`);
            setSaleResult(res.data);
        } catch (err) {
            setError(err.message);
            setSaleResult(null);
        }
    };

    const featured = products.filter((p) => p.FEATURED === 1 || p.IDPRODUCT <= 3).slice(0, 3);

    return (
        <div className="form-stack">
            <div className="page-header">
                <div>
                    <h1>Coffee &amp; Equipment Catalog</h1>
                    <p className="subtitle">
                        Powered by dynamic SQL in <code>PKG_CATALOG.PROD_SEARCH_SP</code> and sale badges from <code>CK_SALE_SF</code>.
                    </p>
                </div>
            </div>

            <Message type="error" text={error} onDismiss={() => setError('')} />

            {featured.length > 0 && (
                <section className="card form-stack">
                    <h2>Featured Roasts &amp; Gear</h2>
                    <div className="grid-3">
                        {featured.map((p) => (
                            <article key={p.IDPRODUCT} className="product-card featured">
                                <div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', alignItems: 'center' }}>
                                        <strong>{p.PRODUCTNAME}</strong>
                                        <span className={`badge ${p.SALE_STATUS === 'ON SALE!' ? 'badge-sale' : 'badge-deal'}`}>
                                            {p.SALE_STATUS}
                                        </span>
                                    </div>
                                    <p className="subtitle">{p.DESCRIPTION}</p>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <strong>${Number(p.PRICE).toFixed(2)}</strong>
                                    <Link className="btn btn-primary btn-sm" to={`/products/${p.IDPRODUCT}`}>
                                        Select Options
                                    </Link>
                                </div>
                            </article>
                        ))}
                    </div>
                </section>
            )}

            <div className="grid-2">
                <section className="card form-stack">
                    <h2>Dynamic Product Search</h2>
                    <form onSubmit={handleSearch} className="form-stack">
                        <div className="form-row">
                            <FormField
                                label="Search Name or Description"
                                hint="Leave blank to list all products"
                                value={q}
                                onChange={(e) => setQ(e.target.value)}
                                placeholder="e.g. Capresso, Sumatra"
                            />
                            <DynamicSelect
                                lookupName="departments"
                                label="Department"
                                blankLabel="All Departments"
                                value={departmentId}
                                onChange={setDepartmentId}
                            />
                        </div>

                        <div className="form-row">
                            <div className="field">
                                <label htmlFor="max-price-listbox">Max Price (List Box)</label>
                                <select
                                    id="max-price-listbox"
                                    size={4}
                                    value={maxPrice}
                                    onChange={(e) => setMaxPrice(e.target.value)}
                                >
                                    <option value="">Any Price</option>
                                    <option value="15">Up to $15.00</option>
                                    <option value="35">Up to $35.00</option>
                                    <option value="150">Up to $150.00</option>
                                </select>
                            </div>

                            <div className="field">
                                <RadioGroup
                                    legend="Sale Filter"
                                    name="onSale"
                                    value={onSale}
                                    onChange={setOnSale}
                                    options={[
                                        { value: '', label: 'All Products' },
                                        { value: 'Y', label: 'On Sale Only' },
                                        { value: 'N', label: 'Regular Deal' },
                                    ]}
                                />
                            </div>
                        </div>

                        <div className="form-row">
                            <div className="field">
                                <label htmlFor="sort-select">Sort By</label>
                                <select
                                    id="sort-select"
                                    value={sort}
                                    onChange={(e) => {
                                        setSort(e.target.value);
                                        setCustomSort('');
                                    }}
                                >
                                    <option value="idProduct">Product ID</option>
                                    <option value="ProductName">Name (A-Z)</option>
                                    <option value="Price">Price (Low to High)</option>
                                    <option value="Price_Desc">Price (High to Low)</option>
                                    <option value="Stock">Stock Level</option>
                                </select>
                            </div>

                            <FormField
                                label="Check Sale Date"
                                type="date"
                                hint="Try 2012-06-10 for Guatamala sale"
                                value={evalDate}
                                onChange={(e) => setEvalDate(e.target.value)}
                            />
                        </div>

                        <FormField
                            label="Custom Sort Override (SQL-Injection Demo)"
                            hint="Optional: test hostile input like price; DROP TABLE bb_product"
                            value={customSort}
                            onChange={(e) => setCustomSort(e.target.value)}
                            placeholder="Leave blank for normal sort"
                        />

                        <div className="form-row">
                            <button type="submit" className="btn btn-primary" disabled={loading}>
                                {loading ? 'Searching...' : 'Search Catalog'}
                            </button>
                            <button type="button" className="btn btn-secondary" onClick={handleReset}>
                                Reset Filters
                            </button>
                        </div>
                    </form>
                </section>

                <section className="card form-stack">
                    <h2>Quick Sale Check (<code>CK_SALE_SF</code>)</h2>
                    <p className="subtitle">
                        Test product 6 on <code>2012-06-10</code> (&quot;ON SALE!&quot;) vs <code>2012-06-19</code> (&quot;Great Deal!&quot;).
                    </p>
                    <form onSubmit={handleCheckSale} className="form-stack">
                        <DynamicSelect
                            lookupName="products"
                            label="Product"
                            includeBlank={false}
                            value={saleProductId}
                            onChange={setSaleProductId}
                        />
                        <FormField
                            label="Check Date"
                            type="date"
                            value={saleDate}
                            onChange={(e) => setSaleDate(e.target.value)}
                            required
                        />
                        <button type="submit" className="btn btn-primary">
                            Check Sale Status
                        </button>
                    </form>
                    {saleResult && (
                        <div className="message message-success">
                            <span>
                                Product #{saleResult.productId} on {saleResult.date}:{' '}
                                <strong>{saleResult.saleStatus}</strong>
                            </span>
                        </div>
                    )}
                </section>
            </div>

            <section className="form-stack">
                <h2>All Matching Products ({products.length})</h2>
                <div className="grid-3">
                    {products.map((p) => (
                        <article key={p.IDPRODUCT} className="product-card">
                            <div className="form-stack" style={{ gap: '0.45rem' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', alignItems: 'center' }}>
                                    <strong>{p.PRODUCTNAME}</strong>
                                    <span className={`badge ${p.SALE_STATUS === 'ON SALE!' ? 'badge-sale' : 'badge-deal'}`}>
                                        {p.SALE_STATUS}
                                    </span>
                                </div>
                                <span className="subtitle">
                                    #{p.IDPRODUCT} · {p.DEPTNAME || 'Unassigned'}
                                </span>
                                <p style={{ margin: 0 }}>{p.DESCRIPTION}</p>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.5rem' }}>
                                <div>
                                    <strong>${Number(p.PRICE).toFixed(2)}</strong>{' '}
                                    <span className="badge badge-stock">Stock: {p.STOCK}</span>
                                </div>
                                <Link className="btn btn-primary btn-sm" to={`/products/${p.IDPRODUCT}`}>
                                    View / Add
                                </Link>
                            </div>
                        </article>
                    ))}
                </div>
            </section>
        </div>
    );
}
