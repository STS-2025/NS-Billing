import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import { CompanyProvider } from './context/CompanyContext'
import { LanguageProvider } from './context/LanguageContext'
import { ToastProvider } from './components/common/Toast'
import { ProtectedRoute } from './components/common/ProtectedRoute'
import { RoleRedirect } from './components/common/RoleRedirect'
import { LoginPage } from './pages/auth/LoginPage'

import { CompanyAdminLayout } from './layouts/CompanyAdminLayout'
import { BranchAdminLayout } from './layouts/BranchAdminLayout'
import { BillingLayout } from './layouts/BillingLayout'

import { CompanyDashboard } from './pages/company/CompanyDashboard'
import { SalesAnalyzerPage } from './pages/company/SalesAnalyzerPage'
import { BranchesPage } from './pages/company/BranchesPage'
import { ProductsPage } from './pages/company/ProductsPage'
import { CategoriesPage } from './pages/company/CategoriesPage'
import { CustomersPage } from './pages/company/CustomersPage'
import { BillsPage } from './pages/company/BillsPage'
import { SalespersonsPage } from './pages/company/SalespersonsPage'
import { CompanySettingsPage } from './pages/company/CompanySettingsPage'
import { StockManagementPage } from './pages/company/StockManagementPage'

import { BranchDashboard } from './pages/branch/BranchDashboard'
import { BranchSalespersonsPage } from './pages/branch/BranchSalespersonsPage'
import { BranchBillsPage } from './pages/branch/BranchBillsPage'
import { BranchStockPage } from './pages/branch/BranchStockPage'
import { BranchSettingsPage } from './pages/branch/BranchSettingsPage'

import { BillingDashboard } from './pages/billing/BillingDashboard'
import { NewBillPage } from './pages/billing/NewBillPage'
import { BillingHistoryPage } from './pages/billing/BillingHistoryPage'

function App() {
  return (
    <AuthProvider>
      <CompanyProvider>
        <LanguageProvider>
          <ToastProvider>
            <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/" element={<RoleRedirect />} />

              {/* NS Asafoetida Company Admin Routes */}
              <Route element={<ProtectedRoute allowedRoles={['company_admin']} />}>
                <Route element={<CompanyAdminLayout />}>
                  <Route path="/company" element={<CompanyDashboard />} />
                  <Route path="/company/analyzer" element={<SalesAnalyzerPage />} />
                  <Route path="/company/tally" element={<Navigate to="/company/analyzer" replace />} />
                  <Route path="/company/branches" element={<BranchesPage />} />
                  <Route path="/company/products" element={<ProductsPage />} />
                  <Route path="/company/stock" element={<StockManagementPage />} />
                  <Route path="/company/categories" element={<CategoriesPage />} />
                  <Route path="/company/customers" element={<CustomersPage />} />
                  <Route path="/company/invoices" element={<BillsPage />} />
                  <Route path="/company/bills" element={<BillsPage />} />
                  <Route path="/company/salespersons" element={<SalespersonsPage />} />
                  <Route path="/company/reports" element={<Navigate to="/company/analyzer" replace />} />
                  <Route path="/company/settings" element={<CompanySettingsPage />} />
                </Route>
              </Route>

              {/* Branch Manager Portal Routes */}
              <Route element={<ProtectedRoute allowedRoles={['branch_admin']} />}>
                <Route element={<BranchAdminLayout />}>
                  <Route path="/branch" element={<BranchDashboard />} />
                  <Route path="/branch/salespersons" element={<BranchSalespersonsPage />} />
                  <Route path="/branch/products" element={<ProductsPage />} />
                  <Route path="/branch/stock" element={<BranchStockPage />} />
                  <Route path="/branch/customers" element={<CustomersPage />} />
                  <Route path="/branch/bills" element={<BranchBillsPage />} />
                  <Route path="/branch/new-bill" element={<NewBillPage />} />
                  <Route path="/branch/settings" element={<BranchSettingsPage />} />
                </Route>
              </Route>

              {/* Salesperson / Counter Operator & Branch Manager Billing Routes */}
              <Route element={<ProtectedRoute allowedRoles={['billing_operator', 'branch_admin']} />}>
                <Route element={<BillingLayout />}>
                  <Route path="/billing" element={<BillingDashboard />} />
                  <Route path="/billing/new" element={<NewBillPage />} />
                  <Route path="/billing/history" element={<BillingHistoryPage />} />
                </Route>
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </ToastProvider>
      </LanguageProvider>
    </CompanyProvider>
  </AuthProvider>
  )
}

export default App
