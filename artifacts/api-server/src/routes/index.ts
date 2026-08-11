import { Router } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import dashboardRouter from "./dashboard";
import categoriesRouter from "./categories";
import productsRouter from "./products";
import inventoryRouter from "./inventory";
import suppliersRouter from "./suppliers";
import customersRouter from "./customers";
import purchasesRouter from "./purchases";
import salesRouter from "./sales";
import cajaRouter from "./caja";
import expensesRouter from "./expenses";
import usersRouter from "./users";
import reportsRouter from "./reports";
import shiftRouter from "./shift";

const router = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(dashboardRouter);
router.use(categoriesRouter);
router.use(productsRouter);
router.use(inventoryRouter);
router.use(suppliersRouter);
router.use(customersRouter);
router.use(purchasesRouter);
router.use(salesRouter);
router.use(cajaRouter);
router.use(expensesRouter);
router.use(usersRouter);
router.use(reportsRouter);
router.use(shiftRouter);

export default router;
