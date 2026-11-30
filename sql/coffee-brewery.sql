--- BB Coffee Brewery System ---
-- ============================================================
-- BREWBEAN'S WEB APP: COMPLETE SETUP SCRIPT (one file, first-time setup)
-- This is the course script with our changes built in. Every change is
-- marked with a comment starting "-- CHANGE". Run it once as a Script (F5)
-- in SQL Developer, on your own schema.
--
-- CHANGES FROM THE COURSE SCRIPT
--   1  BB_BASKETITEM.IDBASKETITEM widened from NUMBER(2) to NUMBER(6)
--      (the key could not pass 99 and the sequence starts at 50)
--   2  BB_BASKETSTATUS.SHIPPER widened from VARCHAR2(5) to VARCHAR2(20)
--   3  BB_PRODUCT STOCK, ORDERED, REORDER now DEFAULT 0 NOT NULL, with
--      checks of 0 or more (a NULL stock made a stock check say "in stock")
--   4  New table BB_PRODUCT_AUDIT and sequence BB_AUDIT_SEQ (our audit trigger)
--   5  Primary key on BB_PROMO
--   6  Unique BB_SHOPPER.USERNAME (needed for login)
--   7  Checks on BB_BASKETITEM: quantity > 0, price >= 0
--   8  Indexes on foreign key columns
--   9  Optional real foreign keys for option columns (commented out)
--  10  Extra demo rows for promotions and reordering (end of script)
--  11  COMMIT at the end
-- ============================================================

CREATE TABLE BB_Department (
	idDepartment number(2)  ,
	DeptName varchar2(25) ,
	DeptDesc varchar2(100) ,
	DeptImage varchar2(25) ,
	CONSTRAINT dept_id_pk2 PRIMARY KEY(idDepartment) );
  
	CREATE TABLE BB_Product (
	idProduct number(2) ,
	ProductName varchar2(25) ,
	Description varchar2(100) ,
	ProductImage varchar2(25),
	Price number(6,2),
	SaleStart date,
	SaleEnd date,
	SalePrice number(6,2),
	Active number(1),
	Featured number(1),
	FeatureStart date,
	FeatureEnd date,
        Type char(1),
        idDepartment number(2),
	 CONSTRAINT prod_id_pk PRIMARY KEY(idProduct),
         CONSTRAINT prod_idDept_fk FOREIGN KEY (idDepartment)
           REFERENCES BB_Department (idDepartment) );
	

CREATE SEQUENCE bb_prodid_seq start with 15;
Alter table bb_product
 ADD (stock number(5,1) DEFAULT 0 NOT NULL,      -- CHANGE 3
      ordered number(3) DEFAULT 0 NOT NULL,
      reorder number(3) DEFAULT 0 NOT NULL );

-- CHANGE 3: stock can never go below zero
ALTER TABLE bb_product ADD CONSTRAINT prod_stock_ck   CHECK (stock   >= 0);
ALTER TABLE bb_product ADD CONSTRAINT prod_ordered_ck CHECK (ordered >= 0);
ALTER TABLE bb_product ADD CONSTRAINT prod_reorder_ck CHECK (reorder >= 0);

-- CHANGE 4: audit trail for product changes (filled by our trigger later)
CREATE SEQUENCE bb_audit_seq START WITH 1;
CREATE TABLE bb_product_audit (
    idaudit     NUMBER(8)     CONSTRAINT prodaudit_id_pk PRIMARY KEY,
    idproduct   NUMBER(2)     CONSTRAINT prodaudit_idprod_fk REFERENCES bb_product (idproduct),
    columnname  VARCHAR2(30),
    oldvalue    VARCHAR2(100),
    newvalue    VARCHAR2(100),
    changedby   VARCHAR2(30)  DEFAULT USER,
    changedat   DATE          DEFAULT SYSDATE );
 
CREATE TABLE bb_Product_request 
  (idRequest NUMBER(4),
   idproduct number(2),
   dtrequest DATE DEFAULT SYSDATE,
   dtrecd DATE,
   cost number(6,2),
   qty number(3),
   idvender number(3),
     CONSTRAINT prodreq_id_pk PRIMARY KEY (idrequest),
     CONSTRAINT prodreq_idprod_fk FOREIGN KEY (idProduct)
                     REFERENCES bb_product (idproduct) );

CREATE TABLE BB_Shopper (
	idShopper number(4),
	FirstName varchar2(15),
	LastName varchar2(20),
	Address varchar2(40),
	City varchar2(20),
	State char(2),
	ZipCode varchar2(15),
	Phone varchar2(10),
	Fax varchar2(10),
	Email varchar2(25),
	UserName varchar2(8),
	Password varchar2(8),
	Cookie number(4) DEFAULT 0,
	dtEntered date DEFAULT SYSDATE,
	Province varchar2(15),
	Country varchar2(15),
	CONSTRAINT shopper_id_pk PRIMARY KEY(idShopper),
	CONSTRAINT shopper_username_uk UNIQUE (UserName) );   -- CHANGE 6

create sequence bb_shopper_seq   start with 30;

  Alter table bb_shopper
  ADD (promo CHAR(1));
  
CREATE TABLE bb_ProductOption (
	idProductoption number(3),
	idoption number(2),
	idProduct number(2),
	CONSTRAINT prodattr_id_pk PRIMARY KEY (idProductoption),
        CONSTRAINT prodopt_prodid_fk FOREIGN KEY(idProduct) REFERENCES BB_Product(idProduct) );

create sequence bb_poption_seq  start with 30;

CREATE TABLE bb_ProductOptionCategory (
	idOptionCategory number(2),
	CategoryName varchar2(25),
	CONSTRAINT prodoptcat_id_pk PRIMARY KEY(idOptionCategory) );

CREATE TABLE bb_ProductOptionDetail (
	idoption number(2),
	OptionName varchar2(25),
	idOptionCategory number(2),
	CONSTRAINT prodoptdet_id_pk PRIMARY KEY (idOption),
        CONSTRAINT prodoptdet_idoptcat_fk FOREIGN KEY(idOptionCategory) REFERENCES bb_ProductOptionCategory(idOptionCategory) );
  
  
 CREATE TABLE bb_Basket (
	idBasket number(5),
	Quantity number(2),
	idShopper number(4),
	OrderPlaced number(1),
	SubTotal number(7,2),
	Total number(7,2),
	Shipping number(5,2),
	Tax number(5,2),
	dtCreated date DEFAULT SYSDATE,
	Promo number(2),
	ShipFirstName varchar2(10),
	ShipLastName varchar2(20),
	ShipAddress varchar2(40),
	ShipCity varchar2(20),
	ShipState varchar2(2),
	ShipZipCode varchar2(15),
	ShipPhone varchar2(10),
	ShipFax varchar2(10),
	ShipEmail varchar2(25),
	BillFirstName varchar2(10),
	BillLastName varchar2(20),
	BillAddress varchar2(40),
	BillCity varchar2(20),
	BillState varchar2(2),
	BillZipCode varchar2(15),
	BillPhone varchar2(10),
	BillFax varchar2(10),
	BillEmail varchar2(25),
	dtOrdered date DEFAULT SYSDATE,
	ShipProvince varchar2(20),
	ShipCountry varchar2(20),
	BillProvince varchar2(20),
	BillCountry varchar2(20),
	CardType char(1) ,
	CardNumber varchar2(20) ,
	ExpMonth char(2),
        ExpYear char(4),
	CardName varchar2(25),
        shipbill char(1) default 'N',
        ShipFlag char(1) default 'N',
        CONSTRAINT bskt_id_pk PRIMARY KEY(idBasket),
         CONSTRAINT bskt_idshopper_fk FOREIGN KEY (idShopper)
           REFERENCES bb_Shopper(idShopper) );
		   
Create sequence bb_idBasket_seq   start with 25; 
   
   
  CREATE TABLE bb_basketItem (
	idBasketItem number(6),   -- CHANGE 1 (was number(2))
	idProduct number(2),
	Price number(6,2),
	Quantity number(2),
	idBasket number(5) ,
	option1 number(2),
	option2 number(2),
	CONSTRAINT bsktitem_id_pk PRIMARY KEY (idBasketItem),
        CONSTRAINT bsktitem_bsktid_fk FOREIGN KEY (idBasket) 
          REFERENCES bb_Basket(idBasket),
        CONSTRAINT bsktitem_idprod_fk FOREIGN KEY (idproduct) 
          REFERENCES bb_Product(idproduct),
        CONSTRAINT bsktitem_qty_ck CHECK (quantity > 0),     -- CHANGE 7
        CONSTRAINT bsktitem_price_ck CHECK (price >= 0) );

Create sequence bb_idBasketitem_seq  start with 50;
  


CREATE TABLE bb_Shipping (
	idRange NUMBER(2),
	Low NUMBER(3),
	High NUMBER(3),
	Fee NUMBER(6,2),
	CONSTRAINT ship_idrange_pk PRIMARY KEY (idRange) ); 

CREATE TABLE bb_Tax (
	idState NUMBER(2),
	State char(2),
	TaxRate NUMBER(4,3),
	CONSTRAINT tax_idstate_pk PRIMARY KEY(idState) ); 
	
	CREATE TABLE bb_BasketStatus (
	idStatus number(5),
	idBasket number(5),
	idStage number(1),
	dtStage date,
	Notes varchar2(50),
        shipper varchar2(20),   -- CHANGE 2 (was varchar2(5))
	ShippingNum varchar2(20),
	CONSTRAINT  basketstatus_pk PRIMARY KEY (idStatus),
        CONSTRAINT BasketStatus_idBasket_fk FOREIGN KEY (idBasket)
          REFERENCES bb_basket(idBasket) );

CREATE SEQUENCE bb_status_seq start with 15;


Create table bb_promolist (
   idshopper number(4),
   month CHAR(3),
   year CHAR(4),
   promo_flag CHAR(2),
   Used CHAR(1) DEFAULT 'N',
     CONSTRAINT promo_uk UNIQUE (idshopper,month,year),
     CONSTRAINT promo_idshopper_fk FOREIGN KEY (idshopper)
        REFERENCES bb_shopper(idshopper) );

Create table bb_promo (
   idPromo char(1),
   amount number(5,2),
   CONSTRAINT promo_id_pk PRIMARY KEY (idPromo) );   -- CHANGE 5

create table bb_blocktest
  ( testcol varchar2(15) );
  
create table bb_test1
  (col1 number(2));
  
create table bb_test2
  (col1 number(2));
 
 create table bb_prod_sales (
     idproduct NUMBER(2),
     month char(3),
     year char(4),
     qty number(5),
     total number(6,2) );

create table bb_shop_sales (
     idshopper NUMBER(4),
     total number(6,2) );

CREATE SEQUENCE bb_prodreq_seq; 

CREATE TABLE bb_audit_logon
  ( userid VARCHAR2(10),
    logdate DATE );

CREATE TABLE bb_trans_log (
   shopper NUMBER(4),
   appaction VARCHAR2(20),
   errcode VARCHAR2(10),
   errmsg VARCHAR2(80) );

CREATE TABLE EMPLOYEE (
 EMPNO               NUMBER(4),
 ENAME               VARCHAR2(10),
 JOB                 VARCHAR2(9),
 MGR                 NUMBER(4),
 HIREDATE            DATE,
 SAL                 NUMBER(7,2),
 COMM                NUMBER(7,2),
 DEPTNO              NUMBER(2) NOT NULL,
 CONSTRAINT EMP_EMPNO_PK PRIMARY KEY (EMPNO),
 CONSTRAINT emp_sal_ck CHECK (sal < 100000) );  


CREATE OR REPLACE VIEW bb_ship_vu
 AS SELECT b.idbasket, b.shipflag, bs.idstage, bs.dtstage, bs.notes,
            bs.shipper, bs.shippingnum
      FROM bb_basket b, bb_basketstatus bs
      WHERE b.idBasket = bs.idBasket;

  

create view bb_basketitem_vu as
   select * from bb_basketitem;

-- CHANGE 8: Oracle does not index foreign key columns on its own
CREATE INDEX bb_basket_idshopper_ix        ON bb_basket (idshopper);
CREATE INDEX bb_basketitem_idbasket_ix     ON bb_basketitem (idbasket);
CREATE INDEX bb_basketitem_idproduct_ix    ON bb_basketitem (idproduct);
CREATE INDEX bb_basketstatus_idbasket_ix   ON bb_basketstatus (idbasket);
CREATE INDEX bb_product_iddepartment_ix    ON bb_product (iddepartment);
CREATE INDEX bb_productoption_idproduct_ix ON bb_productoption (idproduct);
CREATE INDEX bb_product_request_idprod_ix  ON bb_product_request (idproduct);

-- CHANGE 9 (OPTIONAL): real foreign keys for the option columns. The course
-- schema has none. The sample data is valid (option ids 1 to 4, or NULL for
-- equipment), so these create cleanly if you uncomment them.
-- ALTER TABLE bb_productoption ADD CONSTRAINT prodopt_idoption_fk
--   FOREIGN KEY (idoption) REFERENCES bb_productoptiondetail (idoption);
-- ALTER TABLE bb_basketitem ADD CONSTRAINT bsktitem_option1_fk
--   FOREIGN KEY (option1) REFERENCES bb_productoptiondetail (idoption);
-- ALTER TABLE bb_basketitem ADD CONSTRAINT bsktitem_option2_fk
--   FOREIGN KEY (option2) REFERENCES bb_productoptiondetail (idoption);
 



  
  insert into bb_department 
   values(1,'Coffee','Many types of coffee beans','coffee.gif');
insert into bb_department 
   values(2,'Equipment and Supplies','Coffee makers to coffee filters available','machines.gif');
insert into bb_department 
   values(3,'Coffee Club','Benefits of our club membership?','club.gif');
 
 
insert into bb_product(idProduct, type, ProductName, Description, ProductImage, Price, Active, idDepartment) 
  values(1,'E','CapressoBar Model #351', 'A fully programmable pump espresso machine and 10-cup coffee maker complete with GoldTone filter', 'capresso.gif', 99.99, 1, 2);

insert into bb_product(idProduct, type, ProductName, Description, ProductImage, Price, Active, idDepartment) 
  values(2,'E','Capresso Ultima', 'Coffee and Espresso and Cappuccino Machine. Brews from one espresso to two six ounce cups of coffee', 'capresso2.gif', 129.99, 1, 2);

insert into bb_product(idProduct, Type, ProductName, Description, ProductImage, Price, Active, idDepartment) 
  values(3,'E','Eileen 4-cup French Press', 'A unique coffeemaker from those proud craftsmen in windy Normandy.', 'frepress.gif', 32.50, 1, 2);

insert into bb_product(idProduct, Type, ProductName, Description, ProductImage, Price, Active, idDepartment) 
  values(4,'E','Coffee Grinder', 'Avoid blade grinders! This mill grinder allows you to choose a fine grind to a coarse grind.', 'grind.gif', 28.50, 1, 2);

insert into bb_product(idProduct, Type, ProductName, Description, ProductImage, Price, Active, idDepartment) 
  values(5,'C','Sumatra', 'Spicy and intense with herbal aroma. ', 'sumatra.jpg', 10.50, 1, 1);

insert into bb_product(idProduct, Type, ProductName, Description, ProductImage, Price, Active, idDepartment) 
  values(6,'C','Guatamala', 'heavy body, spicy twist, aromatic and smokey flavor.', 'Guatamala.jpg', 10.00, 1, 1);

insert into bb_product(idProduct, Type, ProductName, Description, ProductImage, Price, Active, idDepartment) 
  values(7,'C','Columbia', 'dry, nutty flavor and smoothness', 'columbia.jpg', 10.80, 1, 1);

insert into bb_product(idProduct, Type, ProductName, Description, ProductImage, Price, Active, idDepartment) 
  values(8,'C','Brazil', 'well-balanced mellow flavor, a medium body with hints of cocoa and a mild, nut-like aftertaste', 'brazil.jpg', 10.80, 1, 1);

insert into bb_product(idProduct, Type, ProductName, Description, ProductImage, Price, Active, idDepartment) 
  values(9,'C','Ethiopia', 'distinctive berry-like flavor and aroma, reminds many of a fruity, memorable wine. ', 'ethiopia.jpg', 10.00, 1, 1);

insert into bb_product(idProduct, Type, ProductName, Description, ProductImage, Price, Active, idDepartment) 
  values(10,'C','Espresso', 'dense, caramel-like sweetness with a soft acidity. Roasted somewhat darker than traditional Italian.', 'espresso.jpg', 10.00, 1, 1);
  
  
 insert into bb_shopper (idShopper ,	FirstName ,	LastName ,Address ,
	City ,	State ,	ZipCode ,	Phone ,	Fax ,	Email ,	UserName ,	Password ,	Cookie ,
	dtEntered ,	Province ,	Country )
    values (21, 'John', 'Carter', '21 Front St.', 'Raleigh',
            'NC','54822', '9014317701', NULL, 'Crackjack@aol.com', 'Crackj',
            'flyby', 1, to_date ('13-JAN-2012','DD-MON-YYYY'), NULL, 'USA');
            
insert into bb_shopper (idShopper ,	FirstName ,	LastName ,Address ,
	City ,	State ,	ZipCode ,	Phone ,	Fax ,	Email ,	UserName ,	Password ,	Cookie ,
	dtEntered ,	Province ,	Country )
    values (22, 'Margaret', 'Somner', '287 Walnut Drive', 'Cheasapeake',
            'VA','23321', '7574216559', NULL, 'MargS@infi.net', 'MaryS',
            'pupper', 1, to_date ('03-FEB-2012','DD-MON-YYYY'), NULL, 'USA');

insert into bb_shopper (idShopper ,	FirstName ,	LastName ,Address ,
	City ,	State ,	ZipCode ,	Phone ,	Fax ,	Email ,	UserName ,	Password ,	Cookie ,
	dtEntered ,	Province ,	Country )
    values (23, 'Kenny', 'Ratman', '1 Fun Lane', 'South Park',
            'NC','54674', '9015680902', NULL, 'ratboy@msn.net', 'rat55',
            'kile', 0, to_date ('26-JAN-2012','DD-MON-YYYY'), NULL, 'USA');

insert into bb_shopper (idShopper ,	FirstName ,	LastName ,Address ,
	City ,	State ,	ZipCode ,	Phone ,	Fax ,	Email ,	UserName ,	Password ,	Cookie ,
	dtEntered ,	Province ,	Country )
    values (24, 'Camryn', 'Sonnie', '40162 Talamore', 'South Riding',
            'VA','20152', '7035556868', NULL, 'kids2@xis.net', 'kids2',
            'steel', 1, to_date ('19-MAR-2012','DD-MON-YYYY'), NULL, 'USA');
            
insert into bb_shopper (idShopper ,	FirstName ,	LastName ,Address ,
	City ,	State ,	ZipCode ,	Phone ,	Fax ,	Email ,	UserName ,	Password ,	Cookie ,
	dtEntered ,	Province ,	Country )
    values (25, 'Scott', 'Savid', '11 Pine Grove', 'Hickory',
            'VA','22954', '7578221010', NULL, 'scott1@odu.edu', 'fdwell',
            'tweak', 1, to_date ('19-FEB-2012','DD-MON-YYYY'), NULL, 'USA');
            
insert into bb_shopper (idShopper ,	FirstName ,	LastName ,Address ,
	City ,	State ,	ZipCode ,	Phone ,	Fax ,	Email ,	UserName ,	Password ,	Cookie ,
	dtEntered ,	Province ,	Country )
    values (26, 'Monica', 'Cast', '112 W. 4th', 'Greensburg',
            'VA','27754', '7573217384', NULL, 'gma@earth.net', 'gma1',
            'goofy', 1, to_date ('09-FEB-2012','DD-MON-YYYY'), NULL, 'USA');

insert into bb_shopper (idShopper ,	FirstName ,	LastName ,Address ,
	City ,	State ,	ZipCode ,	Phone ,	Fax ,	Email ,	UserName ,	Password ,	Cookie ,
	dtEntered ,	Province ,	Country )
    values (27, 'Pete', 'Parker', '1 Queens', 'New York',
            'NY','67233', '1013217384', NULL, 'spider@web.net', '',
            '', 0, to_date ('14-FEB-2012','DD-MON-YYYY'), NULL, 'USA');
			

insert into bb_ProductOptionCategory(idOptionCategory, CategoryName) values(1,'Size');
insert into bb_ProductOptionCategory(idOptionCategory, CategoryName) values(2,'Form');

insert into bb_ProductOptionDetail(idOption, OptionName, idOptionCategory) values(1,'1/2 LB.', 1);
insert into bb_ProductOptionDetail(idOption, OptionName, idOptionCategory) values(2,'1 LB.', 1);
insert into bb_ProductOptionDetail(idOption, OptionName, idOptionCategory) values(3,'Whole Bean', 2);
insert into bb_ProductOptionDetail(idOption, OptionName, idOptionCategory) values(4,'Regular Grind', 2);

insert into bb_ProductOption(idProductOption, idOption, idProduct) values(1, 1, 5);
insert into bb_ProductOption(idProductOption, idOption, idProduct) values(2, 2, 5);
insert into bb_ProductOption(idProductOption, idOption, idProduct) values(3, 3, 5);
insert into bb_ProductOption(idProductOption, idOption, idProduct) values(4, 4, 5);
insert into bb_ProductOption(idProductOption, idOption, idProduct) values(5, 1, 6);
insert into bb_ProductOption(idProductOption, idOption, idProduct) values(6, 2, 6);
insert into bb_ProductOption(idProductOption, idOption, idProduct) values(7, 3, 6);
insert into bb_ProductOption(idProductOption, idOption, idProduct) values(8, 4, 6);
insert into bb_ProductOption(idProductOption, idOption, idProduct) values(9, 1, 7);
insert into bb_ProductOption(idProductOption, idOption, idProduct) values(10, 2,7);
insert into bb_ProductOption(idProductOption, idOption, idProduct) values(11, 3, 7);
insert into bb_ProductOption(idProductOption, idOption, idProduct) values(12, 4, 7);
insert into bb_ProductOption(idProductOption, idOption, idProduct) values(13, 1, 8);
insert into bb_ProductOption(idProductOption, idOption, idProduct) values(14, 2, 8);
insert into bb_ProductOption(idProductOption, idOption, idProduct) values(15, 3, 8);
insert into bb_ProductOption(idProductOption, idOption, idProduct) values(16, 4, 8);
insert into bb_ProductOption(idProductOption, idOption, idProduct) values(17, 1, 9);
insert into bb_ProductOption(idProductOption, idOption, idProduct) values(18, 2, 9);
insert into bb_ProductOption(idProductOption, idOption, idProduct) values(19, 3, 9);
insert into bb_ProductOption(idProductOption, idOption, idProduct) values(20, 4, 9);
insert into bb_ProductOption(idProductOption, idOption, idProduct) values(21, 1, 10);
insert into bb_ProductOption(idProductOption, idOption, idProduct) values(22, 2, 10);
insert into bb_ProductOption(idProductOption, idOption, idProduct) values(23, 3, 10);
insert into bb_ProductOption(idProductOption, idOption, idProduct) values(24, 4, 10);
 
insert into bb_basket (idbasket, quantity, idshopper,orderplaced, subtotal, total, shipping, tax, dtcreated, promo)
    values (3, 3, 21, 1, 26.60, 32.40, 5.00, .80, to_date ('23-JAN-2012','DD-MON-YYYY'),0);
insert into bb_basket (idbasket, quantity, idshopper,orderplaced, subtotal, total, shipping, tax, dtcreated, promo)
    values (4, 1, 21, 1, 28.50, 34.36, 5.00, .86, to_date ('12-FEB-2012','DD-MON-YYYY'),0);
insert into bb_basket (idbasket, quantity, idshopper,orderplaced, subtotal, total, shipping, tax, dtcreated, promo)
    values (5, 4, 22, 1, 41.60, 48.47, 5.00, 1.87, to_date ('19-FEB-2012','DD-MON-YYYY'),0);
insert into bb_basket (idbasket, quantity, idshopper,orderplaced, subtotal, total, shipping, tax, dtcreated, promo)
    values (6, 3, 22, 1, 149.99, 161.74, 5.00, 6.75, to_date ('01-MAR-2012','DD-MON-YYYY'),0);
insert into bb_basket (idbasket, quantity, idshopper,orderplaced, subtotal, total, shipping, tax, dtcreated, promo)
    values (7, 2, 23, 1, 21.60, 27.25, 5.00, .65, to_date ('26-JAN-2012','DD-MON-YYYY'),0);
insert into bb_basket (idbasket, quantity, idshopper,orderplaced, subtotal, total, shipping, tax, dtcreated, promo)
    values (8, 2, 23, 1, 21.60, 27.25, 5.00, .65, to_date ('16-FEB-2012','DD-MON-YYYY'),0);
insert into bb_basket (idbasket, quantity, idshopper,orderplaced, subtotal, total, shipping, tax, dtcreated, promo)
    values (9, 2, 23, 1, 21.60, 27.25, 5.00, .65, to_date ('02-MAR-2012','DD-MON-YYYY'),0);
insert into bb_basket (idbasket, quantity, idshopper,orderplaced, subtotal, total, shipping, tax, dtcreated, promo)
    values (10, 3, 24, 1, 38.90, 45.65, 5.00, 1.75, to_date ('07-FEB-2012','DD-MON-YYYY'),0);
insert into bb_basket (idbasket, quantity, idshopper,orderplaced, subtotal, total, shipping, tax, dtcreated, promo)
    values (11, 1, 24, 1, 10.00, 15.45, 5.00, .45, to_date ('27-FEB-2012','DD-MON-YYYY'),0);
insert into bb_basket (idbasket, quantity, idshopper,orderplaced, subtotal, total, shipping, tax, dtcreated, promo)
    values (12, 7, 25, 1, 72.40, 83.66, 8.00, 3.26, to_date ('19-FEB-2012','DD-MON-YYYY'),0);
insert into bb_basket (idbasket, quantity, idshopper,orderplaced, subtotal, total, shipping, tax, dtcreated, promo)
    values (13, 2, 26, 0, 20.00, 0, 0, 0, to_date ('09-FEB-2012','DD-MON-YYYY'),0);
insert into bb_basket (idbasket, quantity, idshopper,orderplaced, subtotal, total, shipping, tax, dtcreated, promo)
    values (14, 0, 26, 0, 0, 0, 0, 0, to_date ('10-FEB-2012','DD-MON-YYYY'),0);
insert into bb_basket (idbasket, quantity, idshopper,orderplaced, subtotal, total, shipping, tax, dtcreated, promo)
    values (15, 2, 27, 0, 16.20, 21.69, 5.00, .49, to_date ('14-FEB-2012','DD-MON-YYYY'),0);
insert into bb_basket (idbasket, quantity, idshopper,orderplaced, subtotal, total, shipping, tax, dtcreated, promo)
    values (16, 2, 27, 0, 16.20, 21.69, 5.00, .49, to_date ('24-FEB-2012','DD-MON-YYYY'),0);
update bb_basket
 set dtordered = dtcreated;
update bb_basket
  set dtordered = NULL
  where orderplaced = 0;
UPDATE bb_basket
  set shipflag = 'N';
update bb_basket
 SET orderplaced = 0
where idbasket = 12;
 
insert into bb_basketItem
      values (15, 6, 5.00, 1, 3, 1, 4);
insert into bb_basketItem
      values (16, 8, 10.80, 2, 3, 2, 4);
insert into bb_basketItem
      values (17, 4, 28.50, 1, 4, NULL, NULL);
insert into bb_basketItem
      values (18, 7, 10.80, 1, 5, 2, 3);
insert into bb_basketItem
      values (19, 8, 10.80, 1, 5, 2, 3);
insert into bb_basketItem
      values (20, 9, 10.00, 1, 5, 2, 3);
insert into bb_basketItem
      values (21, 10, 10.00, 1, 5, 2, 3);
insert into bb_basketItem
      values (22, 10, 10.00, 2, 6, 2, 4);
insert into bb_basketItem
      values (23, 2, 129.99, 1, 6, NULL, NULL);
insert into bb_basketItem
      values (24, 7, 10.80, 1, 7, 2, 3);
insert into bb_basketItem
      values (25, 8, 10.80, 1, 7, 2, 3);
insert into bb_basketItem
      values (26, 7, 10.80, 1, 8, 2, 3);
insert into bb_basketItem
      values (27, 8, 10.80, 1, 8, 2, 3);
insert into bb_basketItem
      values (28, 7, 10.80, 1, 9, 2, 3);
insert into bb_basketItem
      values (29, 8, 10.80, 1, 9, 2, 3);
insert into bb_basketItem
      values (30, 6, 5.00,  1, 10, 1, 3);
insert into bb_basketItem
      values (31, 8, 5.40,  1, 10, 1, 3);
insert into bb_basketItem
      values (32, 4, 28.50, 1, 10, NULL, NULL);
insert into bb_basketItem
      values (33, 9, 10.00, 1, 11, 2, 3);
insert into bb_basketItem
      values (34, 8, 10.80, 2, 12, 2, 3);
insert into bb_basketItem
      values (35, 9, 10.00, 2, 12, 2, 3);
insert into bb_basketItem
      values (36, 6, 10.00, 2, 12, 2, 3);
insert into bb_basketItem
      values (37, 7, 10.80, 1, 12, 2, 3);
insert into bb_basketItem
      values (38, 9, 10.00, 2, 13, 2, 3);
insert into bb_basketItem
      values (40, 8, 10.80, 1, 15, 2, 3);
insert into bb_basketItem
      values (41, 7, 5.40, 1, 15, 1, 3);
insert into bb_basketItem
      values (42, 8, 10.80, 1, 16, 2, 3);
insert into bb_basketItem
      values (43, 7, 5.40, 1, 16, 1, 3);
 
INSERT INTO bb_shipping  VALUES(1,1,5,5.00);
INSERT INTO bb_shipping  VALUES(2,6,10,8.00);
INSERT INTO bb_shipping  VALUES(3,11,99,11.00);
 

	
INSERT INTO bb_tax VALUES(1,'VA',.045);
INSERT INTO bb_tax VALUES(2,'NC',.03);
INSERT INTO bb_tax VALUES(3,'SC',.06);
 
INSERT INTO bb_basketstatus (idstatus, idbasket, idstage, dtstage)
     VALUES (1,3,1,to_date ('24-JAN-2012','DD-MON-YYYY'));
INSERT INTO bb_basketstatus (idstatus, idbasket, idstage, dtstage)
     VALUES (2,3,5,to_date ('25-JAN-2012','DD-MON-YYYY'));
INSERT INTO bb_basketstatus (idstatus, idbasket, idstage, dtstage)
     VALUES (3,4,1,to_date ('13-FEB-2012','DD-MON-YYYY'));
INSERT INTO bb_basketstatus (idstatus, idbasket, idstage, dtstage)
     VALUES (4,4,5,to_date ('14-FEB-2012','DD-MON-YYYY'));
INSERT INTO bb_basketstatus
   VALUES (bb_status_seq.NEXTVAL, 12, 3, NULL, NULL, NULL, NULL);
 
 
insert into bb_promo values ('B', .05);
 
 
INSERT INTO EMPLOYEE VALUES (7839,'KING','PRESIDENT',NULL,to_date ('17-NOV-91','DD-MON-YYYY'),5000,NULL,10);
INSERT INTO EMPLOYEE VALUES (7698,'BLAKE','MANAGER',7839,to_date ('1-MAY-98','DD-MON-YYYY'),2850,NULL,30);
INSERT INTO EMPLOYEE VALUES (7782,'CLARK','MANAGER',7839,to_date ('9-JUN-96','DD-MON-YYYY'),2450,NULL,10);
INSERT INTO EMPLOYEE VALUES (7566,'JONES','MANAGER',7839,to_date ('2-APR-91','DD-MON-YYYY'),2975,NULL,20);
INSERT INTO EMPLOYEE VALUES (7654,'MARTIN','SALESMAN',7698,to_date ('28-SEP-97','DD-MON-YYYY'),1250,1400,30);
INSERT INTO EMPLOYEE VALUES (7499,'ALLEN','SALESMAN',7698,to_date ('20-FEB-99','DD-MON-YYYY'),1600,300,30);
INSERT INTO EMPLOYEE VALUES (7844,'TURNER','SALESMAN',7698,to_date ('8-SEP-99','DD-MON-YYYY'),1500,0,30);
INSERT INTO EMPLOYEE VALUES (7900,'JAMES','CLERK',7698,to_date ('3-DEC-01','DD-MON-YYYY'),950,NULL,30);
INSERT INTO EMPLOYEE VALUES (7521,'WARD','SALESMAN',7698,to_date ('22-FEB-03','DD-MON-YYYY'),1250,500,30);
INSERT INTO EMPLOYEE VALUES (7902,'FORD','ANALYST',7566,to_date ('3-DEC-05','DD-MON-YYYY'),3000,NULL,20);
INSERT INTO EMPLOYEE VALUES (7369,'SMITH','CLERK',7902,to_date ('17-DEC-03','DD-MON-YYYY'),800,NULL,20);
INSERT INTO EMPLOYEE VALUES (7788,'SCOTT','ANALYST',7566,to_date ('09-DEC-04','DD-MON-YYYY'),3000,NULL,20);
INSERT INTO EMPLOYEE VALUES (7876,'ADAMS','CLERK',7788,to_date ('12-JAN-99','DD-MON-YYYY'),1100,NULL,20);
INSERT INTO EMPLOYEE VALUES (7934,'MILLER','CLERK',7782,to_date ('23-JAN-2000','DD-MON-YYYY'),1300,NULL,10);


 insert into bb_test1 values (1);
 insert into bb_test2 values (1);

UPDATE bb_product 
  SET stock = 23, ordered = 0, reorder = 12
  WHERE idproduct = 1;
UPDATE bb_product 
  SET stock = 15, ordered = 0, reorder = 9
  WHERE idproduct = 2  ;
UPDATE bb_product 
  SET stock = 30, ordered = 0, reorder = 15
  WHERE idproduct =  3 ;
UPDATE bb_product 
  SET stock = 26, ordered = 0, reorder = 25
  WHERE idproduct =  4 ;
UPDATE bb_product 
  SET stock = 41, ordered = 0, reorder = 45
  WHERE idproduct =  5 ;
UPDATE bb_product 
  SET stock = 42, ordered = 0, reorder = 35
  WHERE idproduct =  6 ;
UPDATE bb_product 
  SET stock = 61, ordered = 0, reorder = 35
  WHERE idproduct =  7 ;
UPDATE bb_product 
  SET stock = 53, ordered = 0, reorder = 35
  WHERE idproduct =  8 ;
UPDATE bb_product 
  SET stock = 54 , ordered = 0, reorder = 35
  WHERE idproduct =  9 ;
UPDATE bb_product 
  SET stock = 50, ordered = 50, reorder = 50
  WHERE idproduct =  10 ;
UPDATE bb_product
  set salestart = to_date('01-JUN-2012','DD-MON-YYYY'), saleend = to_date('15-JUN-2012','DD-MON-YYYY'), SalePrice = 8.00
  WHERE idProduct = 6;


 
UPDATE bb_basket
  SET shipfirstname='John',shiplastname='Carter',
      shipaddress='21 Front St.',shipcity='Raleigh',
      shipstate='NC',shipzipcode='54822'
   WHERE idBasket = 4;
UPDATE bb_basket
  SET shipfirstname='Margaret',shiplastname='Somner',
      shipaddress='287 Walnut Drive',shipcity='Chesapeake',
      shipstate='VA',shipzipcode='23321'
   WHERE idBasket = 6;
   
   update bb_basketstatus
  SET shipper = 'UPS', shippingnum = 'ZW845584GD89H569',
                  notes = 'Customer called to confirm shipment'
 WHERE idstatus = 2;


-- ============================================================
-- CHANGE 10: extra demo rows so our extra features have data
-- ============================================================

-- Promotions: BB_PROMO has the code 'B' (5%), but no shopper has a promo and
-- BB_PROMOLIST is empty. Give shoppers 21 and 22 a promo for the CURRENT month.
-- ASSUMPTION: PROMO_FLAG holds the promo code ('B'). Confirm with your instructor.
UPDATE bb_shopper SET promo = 'B' WHERE idshopper IN (21, 22);
INSERT INTO bb_promolist (idshopper, month, year, promo_flag, used)
  SELECT idshopper,
         TO_CHAR(SYSDATE, 'MON', 'NLS_DATE_LANGUAGE=ENGLISH'),
         TO_CHAR(SYSDATE, 'YYYY'),
         'B', 'N'
    FROM bb_shopper
   WHERE idshopper IN (21, 22);

-- Reordering: product 10 shows ordered = 50 but BB_PRODUCT_REQUEST is empty.
-- Add the matching request so "receive stock" has something to receive.
-- (Product 5 is below its reorder level with nothing on order: use it to
-- demo "create a reorder".)
INSERT INTO bb_product_request (idrequest, idproduct, dtrequest, cost, qty, idvender)
  VALUES (bb_prodreq_seq.NEXTVAL, 10, SYSDATE - 5, 350.00, 50, 1);

-- ============================================================
-- CHANGE 12: dynamic lookup views, config, lookup registry, and report registry
-- ============================================================

CREATE OR REPLACE VIEW bb_shippers_vu AS
  SELECT 'UPS'   AS shipper_code, 'UPS'   AS shipper_name, 1 AS sort_order FROM DUAL UNION ALL
  SELECT 'FedEx' AS shipper_code, 'FedEx' AS shipper_name, 2 AS sort_order FROM DUAL UNION ALL
  SELECT 'USPS'  AS shipper_code, 'USPS'  AS shipper_name, 3 AS sort_order FROM DUAL UNION ALL
  SELECT 'DHL'   AS shipper_code, 'DHL'   AS shipper_name, 4 AS sort_order FROM DUAL;

CREATE OR REPLACE VIEW bb_stages_vu AS
  SELECT 1 AS idstage, '1 - Order Submitted' AS stage_name FROM DUAL UNION ALL
  SELECT 2 AS idstage, '2 - Processing'      AS stage_name FROM DUAL UNION ALL
  SELECT 3 AS idstage, '3 - Shipped'         AS stage_name FROM DUAL UNION ALL
  SELECT 4 AS idstage, '4 - Backordered'     AS stage_name FROM DUAL UNION ALL
  SELECT 5 AS idstage, '5 - Delivered'       AS stage_name FROM DUAL;

CREATE OR REPLACE VIEW bb_sizes_vu AS
  SELECT idoption, optionname
    FROM bb_productoptiondetail
   WHERE idoptioncategory = 1;

CREATE OR REPLACE VIEW bb_forms_vu AS
  SELECT idoption, optionname
    FROM bb_productoptiondetail
   WHERE idoptioncategory = 2;

CREATE OR REPLACE VIEW bb_baskets_vu AS
  SELECT idbasket,
         'Basket #' || idbasket || ' (Shopper ' || idshopper ||
         CASE WHEN orderplaced = 1 THEN ' - Placed' ELSE ' - Open' END || ')' AS basket_label
    FROM bb_basket;

CREATE OR REPLACE VIEW bb_shoppers_vu AS
  SELECT idshopper,
         idshopper || ' - ' || firstname || ' ' || lastname ||
         CASE WHEN username IS NOT NULL THEN ' (' || username || ')' ELSE '' END AS shopper_label
    FROM bb_shopper;

CREATE OR REPLACE VIEW bb_products_vu AS
  SELECT idproduct,
         idproduct || ' - ' || productname || ' ($' || TO_CHAR(price, 'FM9990.00') || ')' AS product_label
    FROM bb_product;

CREATE TABLE bb_config (
  config_key   VARCHAR2(50)  CONSTRAINT bb_config_pk PRIMARY KEY,
  config_value VARCHAR2(400) NOT NULL,
  description  VARCHAR2(200)
);

INSERT INTO bb_config (config_key, config_value, description)
  VALUES ('STORE_NAME', 'Brewbean''s Coffee Brewery', 'Storefront display name');
INSERT INTO bb_config (config_key, config_value, description)
  VALUES ('LOW_STOCK_THRESHOLD', '15', 'Fallback low stock threshold when reorder is 0');
INSERT INTO bb_config (config_key, config_value, description)
  VALUES ('PROMO_MONTH_RULE', 'CURRENT', 'Promo validation rule (CURRENT month/year)');
INSERT INTO bb_config (config_key, config_value, description)
  VALUES ('STAFF_USERNAMES', 'Crackj,MaryS', 'Comma-separated staff usernames');
INSERT INTO bb_config (config_key, config_value, description)
  VALUES ('DEFAULT_DEPARTMENT', '1', 'Default department ID for 5-arg PROD_ADD_SP');
INSERT INTO bb_config (config_key, config_value, description)
  VALUES ('DEFAULT_PRODUCT_TYPE', 'C', 'Default product type for 5-arg PROD_ADD_SP');
INSERT INTO bb_config (config_key, config_value, description)
  VALUES ('DEFAULT_REORDER_QTY', '50', 'Default reorder quantity for auto-reorder');
INSERT INTO bb_config (config_key, config_value, description)
  VALUES ('DEFAULT_VENDOR_ID', '1', 'Default vendor ID for reorder requests');

CREATE TABLE bb_lookup_registry (
  lookup_name  VARCHAR2(40)  CONSTRAINT bb_lookup_reg_pk PRIMARY KEY,
  table_name   VARCHAR2(64)  NOT NULL,
  value_col    VARCHAR2(64)  NOT NULL,
  label_col    VARCHAR2(64)  NOT NULL,
  order_col    VARCHAR2(64),
  where_clause VARCHAR2(200)
);

INSERT INTO bb_lookup_registry (lookup_name, table_name, value_col, label_col, order_col, where_clause)
  VALUES ('departments', 'BB_DEPARTMENT', 'IDDEPARTMENT', 'DEPTNAME', 'IDDEPARTMENT', NULL);
INSERT INTO bb_lookup_registry (lookup_name, table_name, value_col, label_col, order_col, where_clause)
  VALUES ('products', 'BB_PRODUCTS_VU', 'IDPRODUCT', 'PRODUCT_LABEL', 'IDPRODUCT', NULL);
INSERT INTO bb_lookup_registry (lookup_name, table_name, value_col, label_col, order_col, where_clause)
  VALUES ('states', 'BB_TAX', 'STATE', 'STATE', 'STATE', NULL);
INSERT INTO bb_lookup_registry (lookup_name, table_name, value_col, label_col, order_col, where_clause)
  VALUES ('shippers', 'BB_SHIPPERS_VU', 'SHIPPER_CODE', 'SHIPPER_NAME', 'SORT_ORDER', NULL);
INSERT INTO bb_lookup_registry (lookup_name, table_name, value_col, label_col, order_col, where_clause)
  VALUES ('baskets', 'BB_BASKETS_VU', 'IDBASKET', 'BASKET_LABEL', 'IDBASKET', NULL);
INSERT INTO bb_lookup_registry (lookup_name, table_name, value_col, label_col, order_col, where_clause)
  VALUES ('stages', 'BB_STAGES_VU', 'IDSTAGE', 'STAGE_NAME', 'IDSTAGE', NULL);
INSERT INTO bb_lookup_registry (lookup_name, table_name, value_col, label_col, order_col, where_clause)
  VALUES ('shoppers', 'BB_SHOPPERS_VU', 'IDSHOPPER', 'SHOPPER_LABEL', 'IDSHOPPER', NULL);
INSERT INTO bb_lookup_registry (lookup_name, table_name, value_col, label_col, order_col, where_clause)
  VALUES ('sizes', 'BB_SIZES_VU', 'IDOPTION', 'OPTIONNAME', 'IDOPTION', NULL);
INSERT INTO bb_lookup_registry (lookup_name, table_name, value_col, label_col, order_col, where_clause)
  VALUES ('forms', 'BB_FORMS_VU', 'IDOPTION', 'OPTIONNAME', 'IDOPTION', NULL);

CREATE TABLE bb_report_config (
  report_code  VARCHAR2(40)   CONSTRAINT bb_report_cfg_pk PRIMARY KEY,
  title        VARCHAR2(100)  NOT NULL,
  description  VARCHAR2(250),
  sql_text     VARCHAR2(4000) NOT NULL,
  param_names  VARCHAR2(200),
  staff_only   CHAR(1) DEFAULT 'N' CONSTRAINT bb_report_staff_ck CHECK (staff_only IN ('Y', 'N'))
);

INSERT INTO bb_report_config (report_code, title, description, sql_text, param_names, staff_only)
  VALUES (
    'TOP_SPENDERS',
    'Top Spenders (Ranked)',
    'Ranks all shoppers by total placed order spending using Oracle RANK().',
    'SELECT s.idshopper, s.firstname || '' '' || s.lastname AS shopper_name, NVL(SUM(b.total), 0) AS total_spent, COUNT(b.idbasket) AS orders_placed, RANK() OVER (ORDER BY NVL(SUM(b.total), 0) DESC) AS spender_rank FROM bb_shopper s LEFT JOIN bb_basket b ON b.idshopper = s.idshopper AND b.orderplaced = 1 GROUP BY s.idshopper, s.firstname, s.lastname ORDER BY spender_rank, s.idshopper',
    NULL,
    'N'
  );

INSERT INTO bb_report_config (report_code, title, description, sql_text, param_names, staff_only)
  VALUES (
    'SALES_BY_MONTH',
    'Product Sales by Month',
    'Monthly product revenue and units sold from BB_PROD_SALES (optional 4-digit year).',
    'WITH params AS (SELECT :p1 AS p_year FROM DUAL) SELECT ps.idproduct, p.productname, TRIM(ps.month) AS month, TRIM(ps.year) AS year, ps.qty, ps.total FROM bb_prod_sales ps JOIN bb_product p ON p.idproduct = ps.idproduct CROSS JOIN params WHERE (params.p_year IS NULL OR TRIM(ps.year) = TRIM(params.p_year)) ORDER BY TRIM(ps.year) DESC, ps.total DESC, ps.idproduct',
    'year',
    'N'
  );

INSERT INTO bb_report_config (report_code, title, description, sql_text, param_names, staff_only)
  VALUES (
    'LOW_STOCK',
    'Low Stock Products',
    'Products where current stock is at or below the reorder point.',
    'SELECT idproduct, productname, stock, ordered, reorder, (reorder - stock) AS deficit FROM bb_product WHERE stock <= reorder ORDER BY deficit DESC, idproduct',
    NULL,
    'Y'
  );

INSERT INTO bb_report_config (report_code, title, description, sql_text, param_names, staff_only)
  VALUES (
    'PRODUCT_AUDIT',
    'Product Change Audit Log',
    'Audit trail of product description and price updates (optional product ID).',
    'WITH params AS (SELECT TO_NUMBER(:p1) AS p_idproduct FROM DUAL) SELECT a.idaudit, a.idproduct, p.productname, a.columnname, a.oldvalue, a.newvalue, a.changedby, a.changedat FROM bb_product_audit a JOIN bb_product p ON p.idproduct = a.idproduct CROSS JOIN params WHERE (params.p_idproduct IS NULL OR a.idproduct = params.p_idproduct) ORDER BY a.changedat DESC, a.idaudit DESC',
    'idProduct',
    'Y'
  );

INSERT INTO bb_report_config (report_code, title, description, sql_text, param_names, staff_only)
  VALUES (
    'SHOPPER_SPENDING',
    'Shopper Lifetime Spending',
    'Total placed order spending per shopper via TOT_PURCH_SF (optional shopper ID).',
    'WITH params AS (SELECT TO_NUMBER(:p1) AS p_idshopper FROM DUAL) SELECT s.idshopper, s.firstname || '' '' || s.lastname AS shopper_name, s.username, pkg_reports.tot_purch_sf(s.idshopper) AS total_purchased FROM bb_shopper s CROSS JOIN params WHERE (params.p_idshopper IS NULL OR s.idshopper = params.p_idshopper) ORDER BY total_purchased DESC, s.idshopper',
    'shopperId',
    'N'
  );

INSERT INTO bb_report_config (report_code, title, description, sql_text, param_names, staff_only)
  VALUES (
    'ORDER_STATUS_ALL',
    'Shipping & Status Overview',
    'Order shipping and status history from BB_SHIP_VU (optional basket ID).',
    'WITH params AS (SELECT TO_NUMBER(:p1) AS p_idbasket FROM DUAL) SELECT v.idbasket, v.shipflag, v.idstage, v.dtstage, v.notes, v.shipper, v.shippingnum FROM bb_ship_vu v CROSS JOIN params WHERE (params.p_idbasket IS NULL OR v.idbasket = params.p_idbasket) ORDER BY v.idbasket DESC, v.dtstage DESC',
    'idBasket',
    'N'
  );

-- CHANGE 11: save everything (the course script never commits its inserts)
COMMIT;