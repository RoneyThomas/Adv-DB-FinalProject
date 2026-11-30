const express = require('express');
const { callProcedure, callFunction, parseDate, oracledb } = require('../db/oracle');
const PROCS = require('../db/procedures');
const { requireStaff } = require('../middleware/auth');

const router = express.Router();

// GET /api/v1/products?q=&departmentId=&maxPrice=&onSale=&sort=&date=
router.get('/products', async (req, res) => {
    const { q, departmentId, maxPrice, onSale, sort, date } = req.query;
    const evalDate = parseDate(date);

    const hasFilters =
        q !== undefined ||
        departmentId !== undefined ||
        maxPrice !== undefined ||
        onSale !== undefined ||
        sort !== undefined;

    if (!hasFilters) {
        const result = await callProcedure(PROCS.CATALOG.PROD_LIST, {
            p_date: evalDate,
            p_cursor: { dir: oracledb.BIND_OUT, type: oracledb.CURSOR },
        });
        return res.json({
            columns: result.p_cursor.columns,
            data: result.p_cursor.rows,
        });
    }

    const deptNum =
        departmentId !== undefined && departmentId !== '' ? Number(departmentId) : null;
    const maxPriceNum =
        maxPrice !== undefined && maxPrice !== '' ? Number(maxPrice) : null;

    if (deptNum !== null && !Number.isInteger(deptNum)) {
        return res.status(400).json({ error: 'Invalid departmentId' });
    }
    if (maxPriceNum !== null && Number.isNaN(maxPriceNum)) {
        return res.status(400).json({ error: 'Invalid maxPrice' });
    }

    const result = await callProcedure(PROCS.CATALOG.PROD_SEARCH, {
        p_name: q && q.trim() !== '' ? q.trim() : null,
        p_dept_id: deptNum,
        p_max_price: maxPriceNum,
        p_on_sale: onSale && onSale.trim() !== '' ? onSale.trim().toUpperCase() : null,
        p_sort_col: sort && sort.trim() !== '' ? sort.trim() : 'idProduct',
        p_date: evalDate,
        p_cursor: { dir: oracledb.BIND_OUT, type: oracledb.CURSOR },
    });

    res.json({
        columns: result.p_cursor.columns,
        data: result.p_cursor.rows,
    });
});

// GET /api/v1/products/:id?date=
router.get('/products/:id', async (req, res) => {
    const idProduct = Number(req.params.id);
    if (!Number.isInteger(idProduct)) {
        return res.status(400).json({ error: 'Invalid product id' });
    }

    const result = await callProcedure(PROCS.CATALOG.PROD_DETAIL, {
        p_idproduct: idProduct,
        p_date: parseDate(req.query.date),
        p_prod_cur: { dir: oracledb.BIND_OUT, type: oracledb.CURSOR },
        p_opt_cur: { dir: oracledb.BIND_OUT, type: oracledb.CURSOR },
    });

    res.json({
        data: {
            ...result.p_prod_cur.rows[0],
            options: result.p_opt_cur.rows,
        },
    });
});

// POST /api/v1/products (staff only)
router.post('/products', requireStaff, async (req, res) => {
    const {
        productName,
        description = null,
        productImage = null,
        price,
        active = 1,
        idDepartment = 1,
        type = 'C',
        stock = 0,
        reorder = 0,
    } = req.body;

    if (!productName || price === undefined || price === '') {
        return res.status(400).json({ error: 'productName and price are required' });
    }

    const result = await callProcedure(PROCS.CATALOG.PROD_ADD, {
        p_name: String(productName),
        p_desc: description !== null ? String(description) : null,
        p_image: productImage !== null ? String(productImage) : null,
        p_price: Number(price),
        p_active: Number(active),
        p_iddepartment: Number(idDepartment),
        p_type: String(type).slice(0, 1),
        p_stock: Number(stock),
        p_reorder: Number(reorder),
        p_idproduct: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
    });

    res.status(201).json({
        message: 'Product added successfully',
        data: { idProduct: result.p_idproduct },
    });
});

// PUT /api/v1/products/:id/description (staff only)
router.put('/products/:id/description', requireStaff, async (req, res) => {
    const idProduct = Number(req.params.id);
    const { description } = req.body;

    if (!Number.isInteger(idProduct)) {
        return res.status(400).json({ error: 'Invalid product id' });
    }
    if (!description || !String(description).trim()) {
        return res.status(400).json({ error: 'description is required' });
    }

    await callProcedure(PROCS.CATALOG.PROD_UPDATE_DESC, {
        p_idproduct: idProduct,
        p_desc: String(description),
    });

    res.json({ message: 'Product description updated' });
});

// GET /api/v1/sale?productId=&date=
router.get('/sale', async (req, res) => {
    const productId = Number(req.query.productId);
    if (!Number.isInteger(productId)) {
        return res.status(400).json({ error: 'Valid productId query parameter is required' });
    }

    const status = await callFunction(PROCS.CATALOG.CK_SALE, oracledb.STRING, {
        p_date: parseDate(req.query.date),
        p_idproduct: productId,
    });

    res.json({
        data: {
            productId,
            date: req.query.date || new Date().toISOString().slice(0, 10),
            saleStatus: status,
        },
    });
});

module.exports = router;
