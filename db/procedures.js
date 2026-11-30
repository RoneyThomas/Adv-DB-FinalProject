// Centralized map of Oracle PL/SQL package procedures and functions

module.exports = {
    UTIL: {
        GET_CONFIG: 'pkg_util.get_config_sf',
        IS_STAFF: 'pkg_util.is_staff_sf',
    },
    LOOKUP: {
        GET_LIST: 'pkg_lookup.get_list_sp',
    },
    CATALOG: {
        CK_SALE: 'pkg_catalog.ck_sale_sf',
        PROD_LIST: 'pkg_catalog.prod_list_sp',
        PROD_SEARCH: 'pkg_catalog.prod_search_sp',
        PROD_DETAIL: 'pkg_catalog.prod_detail_sp',
        PROD_ADD: 'pkg_catalog.prod_add_sp',
        PROD_UPDATE_DESC: 'pkg_catalog.prod_update_desc_sp',
    },
    BASKET: {
        CREATE: 'pkg_basket.basket_create_sp',
        ADD_ITEM: 'pkg_basket.basket_add_sp',
        UPDATE_QTY: 'pkg_basket.basket_update_qty_sp',
        REMOVE_ITEM: 'pkg_basket.basket_remove_sp',
        GET_BASKET: 'pkg_basket.basket_get_sp',
        SHOPPER_BASKETS: 'pkg_basket.shopper_baskets_sp',
        TAX_COST: 'pkg_basket.tax_cost_sp',
        SHIP_COST: 'pkg_basket.ship_cost_sf',
        BASKET_TOTAL: 'pkg_basket.basket_total_sp',
        CHECK_STOCK: 'pkg_basket.check_basket_stock_sp',
    },
    INVENTORY: {
        LOW_STOCK: 'pkg_inventory.low_stock_list_sp',
        LIST_REQUESTS: 'pkg_inventory.list_requests_sp',
        REORDER: 'pkg_inventory.reorder_product_sp',
        RECEIVE_STOCK: 'pkg_inventory.receive_stock_sp',
    },
    CHECKOUT: {
        APPLY_PROMO: 'pkg_checkout.promo_apply_sp',
        CHECKOUT: 'pkg_checkout.checkout_sp',
    },
    ORDERS: {
        SHIP: 'pkg_orders.status_ship_sp',
        TRACK: 'pkg_orders.order_track_sp',
    },
    SECURITY: {
        LOGIN_SF: 'pkg_security.login_sf',
        LOGIN_SP: 'pkg_security.login_sp',
    },
    REPORTS: {
        TOT_PURCH: 'pkg_reports.tot_purch_sf',
        SPENDING: 'pkg_reports.spending_report_sp',
        TOP_SPENDERS: 'pkg_reports.top_spenders_sp',
        SALES_SUMMARY: 'pkg_reports.sales_summary_sp',
        LIST: 'pkg_reports.report_list_sp',
        RUN: 'pkg_reports.report_run_sp',
    },
};
