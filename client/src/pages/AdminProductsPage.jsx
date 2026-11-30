import { useEffect, useState } from 'react';
import { apiFetch } from '../api';
import { useAuth } from '../context/AuthContext';
import { DataTable } from '../components/DataTable';
import { DynamicSelect } from '../components/DynamicSelect';
import { FormField } from '../components/FormField';
import { Message } from '../components/Message';

export function AdminProductsPage() {
    const { isStaff } = useAuth();

    // Update description form (Task 1)
    const [selectedProductId, setSelectedProductId] = useState('1');
    const [newDesc, setNewDesc] = useState('');

    // Add product form (Task 2)
    const [productName, setProductName] = useState('');
    const [description, setDescription] = useState('');
    const [productImage, setProductImage] = useState('');
    const [price, setPrice] = useState('');
    const [active, setActive] = useState('1');
    const [idDepartment, setIdDepartment] = useState('1');
    const [type, setType] = useState('C');
    const [stock, setStock] = useState('25');
    const [reorder, setReorder] = useState('10');

    // Same-page search + refreshed product list
    const [searchQ, setSearchQ] = useState('');
    const [products, setProducts] = useState([]);
    const [columns, setColumns] = useState([]);
    const [lookupReload, setLookupReload] = useState(0);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    const loadProducts = async (query = searchQ) => {
        try {
            const qs = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : '';
            const res = await apiFetch(`/products${qs}`);
            setProducts(res.data || []);
            setColumns(res.columns || []);
        } catch (err) {
            setError(err.message);
        }
    };

    useEffect(() => {
        loadProducts('');
    }, []);

    if (!isStaff) {
        return (
            <Message
                type="error"
                text="Staff access required. Sign in as Crackj or MaryS on the Login page."
            />
        );
    }

    const handleUpdateDesc = async (e) => {
        e.preventDefault();
        setError('');
        setSuccess('');
        try {
            await apiFetch(`/products/${selectedProductId}/description`, {
                method: 'PUT',
                body: JSON.stringify({ description: newDesc }),
            });
            setSuccess(`Updated description for Product #${selectedProductId} (audit row logged).`);
            setNewDesc('');
            await loadProducts(searchQ);
        } catch (err) {
            setError(err.message);
        }
    };

    const handleAddProduct = async (e) => {
        e.preventDefault();
        setError('');
        setSuccess('');
        try {
            const res = await apiFetch('/products', {
                method: 'POST',
                body: JSON.stringify({
                    productName,
                    description,
                    productImage,
                    price: Number(price),
                    active: Number(active),
                    idDepartment: Number(idDepartment),
                    type,
                    stock: Number(stock),
                    reorder: Number(reorder),
                }),
            });
            setSuccess(`Added "${productName}" as Product #${res.data.idProduct}.`);
            setProductName('');
            setDescription('');
            setProductImage('');
            setPrice('');
            setLookupReload((k) => k + 1);
            await loadProducts(searchQ);
        } catch (err) {
            setError(err.message);
        }
    };

    const handleSearch = (e) => {
        e.preventDefault();
        loadProducts(searchQ);
    };

    return (
        <div className="form-stack">
            <div className="page-header">
                <div>
                    <h1>Admin Products (Tasks 1 &amp; 2)</h1>
                    <p className="subtitle">
                        Calls <code>PROD_UPDATE_DESC_SP</code>, <code>PROD_ADD_SP</code>, and{' '}
                        <code>PROD_SEARCH_SP</code> / <code>PROD_LIST_SP</code>.
                    </p>
                </div>
            </div>

            <Message type="error" text={error} onDismiss={() => setError('')} />
            <Message type="success" text={success} onDismiss={() => setSuccess('')} />

            <div className="grid-2">
                <section className="card form-stack">
                    <h2>Update Product Description</h2>
                    <form onSubmit={handleUpdateDesc} className="form-stack">
                        <DynamicSelect
                            lookupName="products"
                            label="Select Product"
                            includeBlank={false}
                            value={selectedProductId}
                            onChange={setSelectedProductId}
                            reloadKey={lookupReload}
                        />
                        <FormField
                            label="New Description"
                            as="textarea"
                            rows={3}
                            hint="Assignment test: ID 1 -> CapressoBar Model #388"
                            value={newDesc}
                            onChange={(e) => setNewDesc(e.target.value)}
                            required
                            errorText="Description cannot be empty."
                        />
                        <button type="submit" className="btn btn-primary">
                            Update Description
                        </button>
                    </form>
                </section>

                <section className="card form-stack">
                    <h2>Add New Product</h2>
                    <form onSubmit={handleAddProduct} className="form-stack">
                        <div className="form-row">
                            <FormField
                                label="Product Name"
                                hint="Test: Roasted Blend"
                                value={productName}
                                onChange={(e) => setProductName(e.target.value)}
                                required
                            />
                            <FormField
                                label="Price ($)"
                                type="number"
                                step="0.01"
                                min="0"
                                hint="Test: 9.50"
                                value={price}
                                onChange={(e) => setPrice(e.target.value)}
                                required
                            />
                        </div>
                        <FormField
                            label="Description"
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                        />
                        <div className="form-row">
                            <FormField
                                label="Image Filename"
                                hint="Test: roasted.jpg"
                                value={productImage}
                                onChange={(e) => setProductImage(e.target.value)}
                            />
                            <DynamicSelect
                                lookupName="departments"
                                label="Department"
                                includeBlank={false}
                                value={idDepartment}
                                onChange={setIdDepartment}
                            />
                        </div>
                        <div className="form-row">
                            <FormField
                                label="Active (1 or 0)"
                                type="number"
                                min="0"
                                max="1"
                                value={active}
                                onChange={(e) => setActive(e.target.value)}
                            />
                            <FormField
                                label="Type (C or E)"
                                maxLength={1}
                                value={type}
                                onChange={(e) => setType(e.target.value.toUpperCase())}
                            />
                            <FormField
                                label="Initial Stock"
                                type="number"
                                min="0"
                                value={stock}
                                onChange={(e) => setStock(e.target.value)}
                            />
                            <FormField
                                label="Reorder Level"
                                type="number"
                                min="0"
                                value={reorder}
                                onChange={(e) => setReorder(e.target.value)}
                            />
                        </div>
                        <button type="submit" className="btn btn-primary">
                            Add Product
                        </button>
                    </form>
                </section>
            </div>

            <section className="card form-stack">
                <h2>Product List &amp; Search (Same Page)</h2>
                <form onSubmit={handleSearch} className="form-row">
                    <FormField
                        label="Search Products by Name"
                        value={searchQ}
                        onChange={(e) => setSearchQ(e.target.value)}
                        placeholder="Leave blank to list all"
                    />
                    <button type="submit" className="btn btn-secondary">
                        Search
                    </button>
                    <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => {
                            setSearchQ('');
                            loadProducts('');
                        }}
                    >
                        Show All
                    </button>
                </form>

                <DataTable
                    caption={`Products (${products.length})`}
                    columns={columns}
                    rows={products}
                />
            </section>
        </div>
    );
}
