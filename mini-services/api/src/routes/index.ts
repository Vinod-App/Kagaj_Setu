/* ── API v1 index + module mounting ────────────────────────────── */

import { Hono } from 'hono';
import type { AppEnv } from '../types';
import { ok } from '../lib/response';
import healthRoutes from './health';
import authRoutes from './auth';
import usersRoutes from './users';
import companiesRoutes from './companies';
import officesRoutes from './offices';
import categoriesRoutes from './categories';
import servicesRoutes from './services';
import templatesRoutes from './templates';
import documentsRoutes from './documents';
import processesRoutes from './processes';
import complianceRoutes from './compliance';
import paymentsRoutes from './payments';
import subscriptionsRoutes from './subscriptions';
import adminRoutes from './admin';
import adminBillingRoutes from './admin-billing';
import adminReportsRoutes from './admin-reports';
import notificationsRoutes from './notifications';
import supportRoutes from './support';
import cmsRoutes from './cms';
import objectivesRoutes from './objectives';
import generalApplicationRoutes from './general-application';
import panVatRegistrationRoutes from './pan-vat-registration';
import taxReturnPackRoutes from './tax-return-pack';
import trademarkRegistrationRoutes from './trademark-registration';
import powerOfAttorneyRoutes from './power-of-attorney';
import initialInfoShareRoutes from './initial-info-share';
import rentAgreementRoutes from './rent-agreement';
import empowermentContractRoutes from './empowerment-contract';
import employmentContractRoutes from './employment-contract';
import shareTransferDeedRoutes from './share-transfer-deed';
import liquidationDeregistrationRoutes from './liquidation-deregistration';
import moaAoaAmendmentRoutes from './moa-aoa-amendment';
import companyRegistrationCancellationRoutes from './company-registration-cancellation';
import courtPlaintBakaspatraRoutes from './court-plaint-bakaspatra';
import industryRegistrationRoutes from './industry-registration';
import foreignInvestmentRoutes from './foreign-investment';
import jointVentureRoutes from './joint-venture';
import directorChangeRoutes from './director-change';
import directorAppointmentRoutes from './director-appointment';
import businessAgreementRoutes from './business-agreement';
import soleProprietorshipRoutes from './sole-proprietorship';
import publicToPrivateRoutes from './public-to-private';
import privateToPublicRoutes from './private-to-public';
import foreignCompanyBranchLiaisonRoutes from './foreign-company-branch-liaison';
import companyMergerRoutes from './company-merger';
import nonProfitCompanyRoutes from './non-profit-company';
import publicCompanyMoaAoaRoutes from './public-company-moa-aoa';
import fdiProjectProposalRoutes from './fdi-project-proposal';

export const API_MODULES = [
  'health',
  'auth',
  'users',
  'companies',
  'offices',
  'categories',
  'services',
  'templates',
  'documents',
  'processes',
  'compliance',
  'payments',
  'subscriptions',
  'admin',
  'admin-billing',
  'admin-reports',
  'notifications',
  'support',
  'cms',
  'objectives',
  'general-application',
  'pan-vat-registration'
] as const;

const api = new Hono<AppEnv>();

api.get('/', (c) =>
  ok(c, {
    name: 'eKagajSetu API',
    version: c.env.API_VERSION ?? 'v1',
    environment: c.env.ENVIRONMENT ?? 'development',
    modules: API_MODULES
  })
);

api.route('/health', healthRoutes);
api.route('/auth', authRoutes);
api.route('/users', usersRoutes);
api.route('/companies', companiesRoutes);
api.route('/offices', officesRoutes);
api.route('/categories', categoriesRoutes);
api.route('/services', servicesRoutes);
api.route('/templates', templatesRoutes);
api.route('/documents', documentsRoutes);
api.route('/processes', processesRoutes);
api.route('/compliance', complianceRoutes);
api.route('/payments', paymentsRoutes);
api.route('/subscriptions', subscriptionsRoutes);
api.route('/admin', adminRoutes);
api.route('/admin', adminBillingRoutes);
api.route('/admin/reports', adminReportsRoutes);
api.route('/', notificationsRoutes);
api.route('/support', supportRoutes);
api.route('/cms', cmsRoutes);
api.route('/objectives', objectivesRoutes);
api.route('/general-application', generalApplicationRoutes);
api.route('/pan-vat-registration', panVatRegistrationRoutes);
api.route('/tax-return-pack', taxReturnPackRoutes);
api.route('/trademark-registration', trademarkRegistrationRoutes);
api.route('/power-of-attorney', powerOfAttorneyRoutes);
api.route('/initial-info-share', initialInfoShareRoutes);
api.route('/rent-agreement', rentAgreementRoutes);
api.route('/empowerment-contract', empowermentContractRoutes);
api.route('/employment-contract', employmentContractRoutes);
api.route('/share-transfer-deed', shareTransferDeedRoutes);
api.route('/liquidation-deregistration', liquidationDeregistrationRoutes);
api.route('/moa-aoa-amendment', moaAoaAmendmentRoutes);
api.route('/company-registration-cancellation', companyRegistrationCancellationRoutes);
api.route('/court-plaint-bakaspatra', courtPlaintBakaspatraRoutes);
api.route('/industry-registration', industryRegistrationRoutes);
api.route('/foreign-investment', foreignInvestmentRoutes);
api.route('/joint-venture', jointVentureRoutes);
api.route('/director-change', directorChangeRoutes);
api.route('/director-appointment', directorAppointmentRoutes);
api.route('/business-agreement', businessAgreementRoutes);
api.route('/sole-proprietorship', soleProprietorshipRoutes);
api.route('/public-to-private', publicToPrivateRoutes);
api.route('/private-to-public', privateToPublicRoutes);
api.route('/foreign-company-branch-liaison', foreignCompanyBranchLiaisonRoutes);
api.route('/company-merger', companyMergerRoutes);
api.route('/non-profit-company', nonProfitCompanyRoutes);
api.route('/public-company-moa-aoa', publicCompanyMoaAoaRoutes);
api.route('/fdi-project-proposal', fdiProjectProposalRoutes);

export default api;
