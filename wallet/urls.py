from django.urls import path, include
from django.views.generic import TemplateView
from users import api_views as users_api_views
from . import views
from . import api_views

app_name = 'wallet'

# ----------------------------------------------------
# REST API URLs (JSON for Android & React Web)
# ----------------------------------------------------
api_patterns = [
    # Account Deletion (LGPD Art. 18 & App Store / Play Store Policy)
    path('auth/account/', users_api_views.DeleteAccountAPIView.as_view(), name='api_delete_account'),

    # Healthcheck (Deploy / Docker / Cloud)
    path('health/', api_views.HealthCheckAPIView.as_view(), name='api_health'),

    # Dashboard
    path('dashboard/', api_views.DashboardAPIView.as_view(), name='api_dashboard'),

    # Transactions
    path('transactions/', api_views.TransactionListCreateAPIView.as_view(), name='api_transactions_list'),
    path('transactions/import/', api_views.StatementImportAPIView.as_view(), name='api_transactions_import'),
    path('transactions/<int:pk>/', api_views.TransactionDetailAPIView.as_view(), name='api_transaction_detail'),

    # Accounts
    path('accounts/', api_views.AccountListCreateAPIView.as_view(), name='api_accounts_list'),
    path('accounts/<int:pk>/', api_views.AccountDetailAPIView.as_view(), name='api_account_detail'),

    # Categories
    path('categories/', api_views.CategoryListCreateAPIView.as_view(), name='api_categories_list'),
    path('categories/<int:pk>/', api_views.CategoryDetailAPIView.as_view(), name='api_category_detail'),

    # Budgets (Metas por Categoria)
    path('budgets/', api_views.BudgetListCreateAPIView.as_view(), name='api_budgets_list'),
    path('budgets/<int:pk>/', api_views.BudgetDetailAPIView.as_view(), name='api_budget_detail'),
]

# ----------------------------------------------------
# Django Template URLs (Legacy Web fallback)
# ----------------------------------------------------
urlpatterns = [
    # Dashboard
    path('', views.DashboardView.as_view(), name='dashboard'),

    # --- CRUD de Transações (HTML) ---
    path('transaction/expense/new/', views.ExpenseCreateView.as_view(), name='expense_create'),
    path('transaction/income/new/', views.IncomeCreateView.as_view(), name='income_create'),
    path('transaction/', views.TransactionListView.as_view(), name='transaction_list'),
    path('transaction/<int:pk>/edit/', views.TransactionUpdateView.as_view(), name='transaction_edit'),
    path('transaction/<int:pk>/delete/', views.TransactionDeleteView.as_view(), name='transaction_delete'),

    # --- CRUD de Contas (HTML) ---
    path('accounts/', views.AccountListView.as_view(), name='account_list'),
    path('accounts/new/', views.AccountCreateView.as_view(), name='account_create'),
    path('accounts/<int:pk>/edit/', views.AccountUpdateView.as_view(), name='account_edit'),
    path('accounts/<int:pk>/delete/', views.AccountDeleteView.as_view(), name='account_delete'),

    # --- CRUD de Categorias (HTML) ---
    path('categories/', views.CategoryListView.as_view(), name='category_list'),
    path('categories/new/', views.CategoryCreateView.as_view(), name='category_create'),
    path('categories/<int:pk>/edit/', views.CategoryUpdateView.as_view(), name='category_edit'),
    path('categories/<int:pk>/delete/', views.CategoryDeleteView.as_view(), name='category_delete'),

    # Public Legal & Play Store Compliance Pages (no auth required)
    path('privacy-policy/', TemplateView.as_view(template_name='legal/privacy_policy.html'), name='privacy_policy'),
    path('terms-of-service/', TemplateView.as_view(template_name='legal/terms_of_service.html'), name='terms_of_service'),
    path('account-deletion/', TemplateView.as_view(template_name='legal/account_deletion.html'), name='account_deletion'),

    # API Namespace
    path('api/v1/', include((api_patterns, 'api'), namespace='api')),
]