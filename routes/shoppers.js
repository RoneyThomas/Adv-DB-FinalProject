const express = require('express');
const { execute, oracledb } = require('../db/oracle');

const router = express.Router();

const SHOPPER_COLUMNS = `
    idShopper, FirstName, LastName, Address, City, State, ZipCode,
    Phone, Fax, Email, UserName, Cookie, dtEntered, Province, Country, promo
`;

// GET /api/v1/shoppers
router.get('/', async (req, res) => {
    const result = await execute(
        `SELECT ${SHOPPER_COLUMNS}
           FROM BB_Shopper
          ORDER BY idShopper`
    );
    res.json({ data: result.rows });
});

// GET /api/v1/shoppers/:id
router.get('/:id', async (req, res) => {
    const idShopper = Number(req.params.id);
    if (!Number.isInteger(idShopper)) {
        return res.status(400).json({ error: 'Invalid shopper id' });
    }

    const result = await execute(
        `SELECT ${SHOPPER_COLUMNS}
           FROM BB_Shopper
          WHERE idShopper = :idShopper`,
        { idShopper }
    );

    if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Shopper not found' });
    }

    const promoResult = await execute(
        `SELECT pl.month, pl.year, pl.promo_flag, pl.used, p.amount
           FROM BB_Promolist pl
           LEFT JOIN BB_Promo p ON p.idPromo = pl.promo_flag
          WHERE pl.idshopper = :idShopper`,
        { idShopper }
    );

    res.json({
        data: {
            ...result.rows[0],
            promos: promoResult.rows,
        },
    });
});

// GET /api/v1/shoppers/:id/baskets
router.get('/:id/baskets', async (req, res) => {
    const idShopper = Number(req.params.id);
    if (!Number.isInteger(idShopper)) {
        return res.status(400).json({ error: 'Invalid shopper id' });
    }

    const result = await execute(
        `SELECT idBasket, Quantity, idShopper, OrderPlaced, SubTotal, Total,
                Shipping, Tax, dtCreated, dtOrdered, Promo, ShipFlag
           FROM BB_Basket
          WHERE idShopper = :idShopper
          ORDER BY dtCreated DESC, idBasket DESC`,
        { idShopper }
    );
    res.json({ data: result.rows });
});

// POST /api/v1/shoppers
router.post('/', async (req, res) => {
    const {
        firstName,
        lastName,
        address = null,
        city = null,
        state = null,
        zipCode = null,
        phone = null,
        email,
        userName,
        password,
        province = null,
        country = 'USA',
    } = req.body;

    if (!firstName || !lastName || !email || !userName || !password) {
        return res.status(400).json({
            error: 'firstName, lastName, email, userName, and password are required',
        });
    }

    const result = await execute(
        `INSERT INTO BB_Shopper (
            idShopper, FirstName, LastName, Address, City, State, ZipCode,
            Phone, Email, UserName, Password, Province, Country
         ) VALUES (
            bb_shopper_seq.NEXTVAL, :firstName, :lastName, :address, :city, :state, :zipCode,
            :phone, :email, :userName, :password, :province, :country
         )
         RETURNING idShopper INTO :idShopper`,
        {
            firstName,
            lastName,
            address,
            city,
            state,
            zipCode,
            phone,
            email,
            userName,
            password,
            province,
            country,
            idShopper: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        }
    );

    res.status(201).json({
        message: 'Shopper registered',
        data: { idShopper: result.outBinds.idShopper[0], userName },
    });
});

// POST /api/v1/shoppers/login (also mounted at /api/v1/auth/login if desired)
router.post('/login', async (req, res) => {
    const { userName, password } = req.body;
    if (!userName || !password) {
        return res.status(400).json({ error: 'userName and password are required' });
    }

    const result = await execute(
        `SELECT ${SHOPPER_COLUMNS}
           FROM BB_Shopper
          WHERE UserName = :userName AND Password = :password`,
        { userName, password }
    );

    if (result.rows.length === 0) {
        return res.status(401).json({ error: 'Invalid username or password' });
    }

    res.json({
        message: 'Login successful',
        data: result.rows[0],
    });
});

module.exports = router;

