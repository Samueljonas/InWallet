import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { api, fetchAll } from "../api/client";
import { useAuth } from "../contexts/AuthContext";
import { Account, Budget, Category } from "../types";
import {
  Button,
  Card,
  Chip,
  EmptyState,
  Field,
  Header,
  Screen,
  SectionTitle,
} from "../components/ui";
import { LegalDocType, LegalModal } from "../components/LegalModal";
import { UpgradeModal } from "../components/UpgradeModal";
import { AccountSecurityScreen } from "./AccountSecurityScreen";
import { Icon, IconName } from "../components/Icon";
import { radius, spacing } from "../theme";
import { createThemedStyles, useTheme } from "../contexts/ThemeContext";
import {
  confirmAction,
  extractErrorMessage,
  formatCurrency,
  formatCurrencyInput,
  formatDate,
  notify,
  parseAmount,
} from "../utils/format";

type ManageView =
  | "menu"
  | "accounts"
  | "categories"
  | "budgets"
  | "subscription"
  | "security";

interface RowProps {
  title: string;
  subtitle?: string;
  badge?: string;
  badgeColor?: string;
  editing: boolean;
  editValue: string;
  onEditChange: (v: string) => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSaveEdit: () => void;
  onDelete: () => void;
}

const ItemRow: React.FC<RowProps> = (p) => {
  const { colors, shadowCard } = useTheme();
  const styles = useStyles();
  return (
    <View style={[styles.row, shadowCard]}>
      {p.editing ? (
        <View style={{ flex: 1 }}>
          <Field
            value={p.editValue}
            onChangeText={p.onEditChange}
            placeholder="Novo nome"
            autoFocus
          />
          <View style={styles.editActions}>
            <Button title="Salvar" small onPress={p.onSaveEdit} />
            <Button
              title="Cancelar"
              small
              variant="ghost"
              onPress={p.onCancelEdit}
            />
          </View>
        </View>
      ) : (
        <>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>{p.title}</Text>
            {!!p.subtitle && <Text style={styles.rowSub}>{p.subtitle}</Text>}
          </View>
          {!!p.badge && (
            <View
              style={[
                styles.rowBadge,
                {
                  backgroundColor: p.badgeColor
                    ? `${p.badgeColor}18`
                    : colors.surfaceAlt,
                },
              ]}
            >
              <Text
                style={[
                  styles.rowBadgeText,
                  { color: p.badgeColor || colors.textMuted },
                ]}
              >
                {p.badge}
              </Text>
            </View>
          )}
          <TouchableOpacity
            onPress={p.onStartEdit}
            hitSlop={8}
            style={styles.iconBtn}
            accessibilityLabel="Editar item"
            accessibilityRole="button"
          >
            <Icon name="edit" size={14} color={colors.textMuted} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={p.onDelete}
            hitSlop={8}
            style={styles.iconBtn}
            accessibilityLabel="Excluir item"
            accessibilityRole="button"
          >
            <Icon name="trash" size={14} color={colors.expense} />
          </TouchableOpacity>
        </>
      )}
    </View>
  );
};

interface MenuRowProps {
  icon: IconName;
  title: string;
  subtitle?: string;
  tag?: string;
  proTag?: boolean;
  onPress: () => void;
  last?: boolean;
}

const MenuRow: React.FC<MenuRowProps> = ({
  icon,
  title,
  subtitle,
  tag,
  proTag,
  onPress,
  last,
}) => {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <TouchableOpacity
      style={[styles.menuRow, !last && styles.menuRowBorder]}
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={title}
    >
      <View style={styles.menuIconWrap}>
        <Icon name={icon} size={16} color={colors.textMuted} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.menuTitle}>{title}</Text>
        {!!subtitle && <Text style={styles.menuSubtitle}>{subtitle}</Text>}
      </View>
      {proTag && (
        <View style={styles.proPill}>
          <Text style={styles.proPillText}>PRO</Text>
        </View>
      )}
      {!!tag && <Text style={styles.menuTag}>{tag}</Text>}
      <Icon name="arrow-right" size={14} color={colors.textFaint} />
    </TouchableOpacity>
  );
};

export const ManageScreen: React.FC<{
  refreshKey: number;
  onChanged: () => void;
}> = ({ refreshKey, onChanged }) => {
  const { user, logout, refreshUser } = useAuth();
  const { colors, name: themeName, setTheme } = useTheme();
  const styles = useStyles();

  const [view, setView] = useState<ManageView>("menu");
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");

  const [newAccName, setNewAccName] = useState("");
  const [newAccBalance, setNewAccBalance] = useState("");
  const [newCatName, setNewCatName] = useState("");
  const [newCatType, setNewCatType] = useState<"expense" | "income">("expense");

  const [budgetCatId, setBudgetCatId] = useState<number | null>(null);
  const [budgetAmount, setBudgetAmount] = useState("");
  const [saving, setSaving] = useState(false);
  const [managingSub, setManagingSub] = useState(false);
  const [legalDoc, setLegalDoc] = useState<LegalDocType>(null);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);

  const isPro = !!user?.is_pro;

  const load = useCallback(async () => {
    try {
      // Só consulta /api/v1/budgets/ quando o usuário é PRO, evitando erro 403 para contas gratuitas
      const [accs, cats, bgs] = await Promise.all([
        fetchAll<Account>("/api/v1/accounts/"),
        fetchAll<Category>("/api/v1/categories/"),
        isPro ? fetchAll<Budget>("/api/v1/budgets/") : Promise.resolve<Budget[]>([]),
      ]);
      setAccounts(accs);
      setCategories(cats);
      setBudgets(bgs);
      const expCats = cats.filter((c) => c.type === "expense");
      setBudgetCatId((cur) => cur ?? expCats[0]?.id ?? null);
    } catch (err) {
      notify(
        "Falha ao carregar",
        extractErrorMessage(err, "Não foi possível carregar seus cadastros."),
        "error",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isPro]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  function startEdit(key: string, current: string) {
    setEditingKey(key);
    setEditValue(current);
  }

  async function saveEdit(kind: "accounts" | "categories", id: number) {
    if (!editValue.trim()) return;
    try {
      await api.patch(`/api/v1/${kind}/${id}/`, { name: editValue.trim() });
      setEditingKey(null);
      await load();
      onChanged();
      notify("Atualizado", "Alteração salva com sucesso.", "success");
    } catch (err) {
      notify("Não foi possível salvar", extractErrorMessage(err), "error");
    }
  }

  async function addAccount() {
    if (!newAccName.trim()) {
      notify("Nome obrigatório", "Informe o nome da conta.", "warning");
      return;
    }
    if (!isPro && accounts.length >= 2) {
      setShowUpgradeModal(true);
      return;
    }
    const initial = newAccBalance.trim() ? parseAmount(newAccBalance) : 0;
    if (initial === null || initial < 0) {
      notify("Saldo inválido", "Informe um saldo inicial válido (ex: 150,00).", "warning");
      return;
    }
    try {
      setSaving(true);
      await api.post("/api/v1/accounts/", {
        name: newAccName.trim(),
        balance: initial.toFixed(2),
      });
      setNewAccName("");
      setNewAccBalance("");
      await load();
      onChanged();
      notify("Conta criada", "Nova conta adicionada com sucesso.", "success");
    } catch (err) {
      notify("Não foi possível criar", extractErrorMessage(err), "error");
    } finally {
      setSaving(false);
    }
  }

  async function addCategory() {
    if (!newCatName.trim()) {
      notify("Nome obrigatório", "Informe o nome da categoria.", "warning");
      return;
    }
    try {
      setSaving(true);
      await api.post("/api/v1/categories/", {
        name: newCatName.trim(),
        type: newCatType,
      });
      setNewCatName("");
      await load();
      onChanged();
      notify("Categoria criada", "Nova categoria adicionada.", "success");
    } catch (err) {
      notify("Não foi possível criar", extractErrorMessage(err), "error");
    } finally {
      setSaving(false);
    }
  }

  async function saveBudget() {
    if (!isPro) {
      setShowUpgradeModal(true);
      return;
    }
    if (!budgetCatId) {
      notify("Atenção", "Selecione uma categoria de despesa.", "warning");
      return;
    }
    const val = parseAmount(budgetAmount);
    if (val === null || val <= 0) {
      notify("Valor inválido", "Informe um limite mensal maior que zero.", "warning");
      return;
    }
    try {
      setSaving(true);
      await api.post("/api/v1/budgets/", {
        category: budgetCatId,
        amount: val.toFixed(2),
      });
      setBudgetAmount("");
      await load();
      onChanged();
      notify("Meta salva", "Limite mensal atualizado com sucesso.", "success");
    } catch (err) {
      notify("Não foi possível salvar", extractErrorMessage(err), "error");
    } finally {
      setSaving(false);
    }
  }

  async function removeBudget(bg: Budget) {
    const ok = await confirmAction(
      `Remover meta de "${bg.category_name}"?`,
      "A categoria continuará existindo normalmente, apenas o alerta de limite mensal será removido.",
    );
    if (!ok) return;
    try {
      await api.delete(`/api/v1/budgets/${bg.id}/`);
      await load();
      onChanged();
      notify("Meta removida", "O limite mensal foi removido.", "info");
    } catch (err) {
      notify("Não foi possível remover", extractErrorMessage(err), "error");
    }
  }

  async function removeAccount(acc: Account) {
    const ok = await confirmAction(
      `Excluir conta "${acc.name}"?`,
      "Todas as transações desta conta também serão removidas. Essa ação não pode ser desfeita.",
    );
    if (!ok) return;
    try {
      await api.delete(`/api/v1/accounts/${acc.id}/`);
      await load();
      onChanged();
      notify("Conta excluída", `Conta "${acc.name}" removida.`, "info");
    } catch (err) {
      notify("Não foi possível excluir", extractErrorMessage(err), "error");
    }
  }

  async function removeCategory(cat: Category) {
    const ok = await confirmAction(
      `Excluir categoria "${cat.name}"?`,
      "Só é possível excluir categorias sem transações vinculadas.",
    );
    if (!ok) return;
    try {
      await api.delete(`/api/v1/categories/${cat.id}/`);
      await load();
      onChanged();
      notify("Categoria excluída", `Categoria "${cat.name}" removida.`, "info");
    } catch (err) {
      notify("Não foi possível excluir", extractErrorMessage(err), "error");
    }
  }

  async function handleSwitchPlan(targetCycle: "monthly" | "yearly") {
    try {
      setManagingSub(true);
      await api.post("/accounts/api/v1/auth/subscription/change-plan/", {
        period: targetCycle,
      });
      await refreshUser();
      notify(
        "Plano atualizado",
        targetCycle === "yearly"
          ? "Ciclo alterado para Anual (R$ 119,00/ano)."
          : "Ciclo alterado para Mensal (R$ 14,90/mês).",
        "success",
      );
    } catch (err) {
      notify("Falha ao trocar plano", extractErrorMessage(err), "error");
    } finally {
      setManagingSub(false);
    }
  }

  async function handleCancelSubscription(immediate: boolean) {
    const ok = await confirmAction(
      immediate ? "Encerrar PRO imediatamente?" : "Cancelar renovação automática?",
      immediate
        ? "Sua conta voltará imediatamente para o plano Gratuito."
        : "Você continuará com os benefícios PRO até o fim do período vigente.",
      immediate ? "Encerrar agora" : "Agendar cancelamento",
    );
    if (!ok) return;
    try {
      setManagingSub(true);
      await api.post("/accounts/api/v1/auth/subscription/cancel/", {
        immediate,
      });
      await refreshUser();
      notify(
        immediate ? "Plano encerrado" : "Cancelamento agendado",
        immediate
          ? "Sua conta retornou ao plano Gratuito."
          : "Acesso PRO mantido até o fim do período atual.",
        "info",
      );
    } catch (err) {
      notify("Falha ao cancelar", extractErrorMessage(err), "error");
    } finally {
      setManagingSub(false);
    }
  }

  if (view === "security") {
    return <AccountSecurityScreen onGoBack={() => setView("menu")} />;
  }

  const expenseCats = categories.filter((c) => c.type === "expense");
  const incomeCats = categories.filter((c) => c.type === "income");

  const renderBackButton = () => (
    <TouchableOpacity
      onPress={() => {
        setView("menu");
        setEditingKey(null);
      }}
      style={styles.backBtn}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel="Voltar para Ajustes"
    >
      <Icon name="arrow-left" size={16} color={colors.text} />
    </TouchableOpacity>
  );

  const renderCategory = (cat: Category) => (
    <ItemRow
      key={cat.id}
      title={cat.name}
      badge={cat.type === "expense" ? "Despesa" : "Receita"}
      badgeColor={cat.type === "expense" ? colors.expense : colors.income}
      editing={editingKey === `cat-${cat.id}`}
      editValue={editValue}
      onEditChange={setEditValue}
      onStartEdit={() => startEdit(`cat-${cat.id}`, cat.name)}
      onCancelEdit={() => setEditingKey(null)}
      onSaveEdit={() => saveEdit("categories", cat.id)}
      onDelete={() => removeCategory(cat)}
    />
  );

  const userInitials =
    user?.first_name && user?.last_name
      ? `${user.first_name[0]}${user.last_name[0]}`.toUpperCase()
      : (user?.username || "IW").slice(0, 2).toUpperCase();

  const headerTitle =
    view === "accounts"
      ? "Contas Bancárias"
      : view === "categories"
      ? "Categorias"
      : view === "budgets"
      ? "Metas de Gastos"
      : view === "subscription"
      ? "Assinatura"
      : "Ajustes";

  const headerSubtitle =
    view === "accounts"
      ? isPro
        ? "Carteiras e contas ilimitadas"
        : `Plano Gratuito • ${accounts.length}/2 contas`
      : view === "categories"
      ? `${categories.length} categorias cadastradas`
      : view === "budgets"
      ? "Limites mensais por categoria de despesa"
      : view === "subscription"
      ? "Gerencie seu plano InWallet"
      : "Conta, cadastros e preferências";

  return (
    <Screen fluid>
      <Header
        title={headerTitle}
        subtitle={headerSubtitle}
        left={view !== "menu" ? renderBackButton() : undefined}
      />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              load();
            }}
            tintColor={colors.primary}
          />
        }
      >
        {view === "menu" && (
          <>
            {/* Resumo compacto do perfil */}
            {user && (
              <Card style={styles.profileCard}>
                <View style={styles.profileRow}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>{userInitials}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={styles.profileNameRow}>
                      <Text style={styles.profileName} numberOfLines={1}>
                        {user.first_name
                          ? `${user.first_name} ${user.last_name || ""}`.trim()
                          : user.username}
                      </Text>
                      <View
                        style={[
                          styles.planBadge,
                          isPro && styles.planBadgePro,
                        ]}
                      >
                        <Text
                          style={[
                            styles.planBadgeText,
                            isPro && styles.planBadgeTextPro,
                          ]}
                        >
                          {isPro ? "PRO" : "Gratuito"}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.profileEmail} numberOfLines={1}>
                      {user.email || `@${user.username}`}
                    </Text>
                  </View>
                </View>
              </Card>
            )}

            {/* Grupo 1: Organização Financeira */}
            <Text style={styles.groupLabel}>Organização financeira</Text>
            <Card style={styles.menuCard}>
              <MenuRow
                icon="wallet"
                title="Contas bancárias"
                subtitle="Carteiras, bancos e saldos iniciais"
                tag={isPro ? `${accounts.length}` : `${accounts.length}/2`}
                onPress={() => setView("accounts")}
              />
              <MenuRow
                icon="transactions"
                title="Categorias"
                subtitle="Receitas e despesas personalizadas"
                tag={`${categories.length}`}
                onPress={() => setView("categories")}
              />
              <MenuRow
                icon="target"
                title="Metas de gastos"
                subtitle="Tetos mensais por categoria"
                proTag={!isPro}
                tag={isPro ? `${budgets.length}` : undefined}
                onPress={() => setView("budgets")}
                last
              />
            </Card>

            {/* Grupo 2: Conta & Preferências */}
            <Text style={styles.groupLabel}>Conta e preferências</Text>
            <Card style={styles.menuCard}>
              <View style={[styles.menuRow, styles.menuRowBorder]}>
                <View style={styles.menuIconWrap}>
                  <Icon
                    name={themeName === "dark" ? "moon" : "sun"}
                    size={16}
                    color={colors.textMuted}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.menuTitle}>Aparência</Text>
                  <Text style={styles.menuSubtitle}>
                    {themeName === "dark" ? "Tema Escuro" : "Tema Claro"}
                  </Text>
                </View>
                <View style={styles.themePills}>
                  <TouchableOpacity
                    style={[
                      styles.themePill,
                      themeName === "dark" && styles.themePillActive,
                    ]}
                    onPress={() => setTheme("dark")}
                  >
                    <Text
                      style={[
                        styles.themePillText,
                        themeName === "dark" && styles.themePillTextActive,
                      ]}
                    >
                      Escuro
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.themePill,
                      themeName === "light" && styles.themePillActive,
                    ]}
                    onPress={() => setTheme("light")}
                  >
                    <Text
                      style={[
                        styles.themePillText,
                        themeName === "light" && styles.themePillTextActive,
                      ]}
                    >
                      Claro
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              <MenuRow
                icon="spark"
                title="Assinatura"
                subtitle={
                  isPro
                    ? `InWallet PRO (${user?.billing_cycle === "monthly" ? "Mensal" : "Anual"})`
                    : "Plano Gratuito • Ver benefícios PRO"
                }
                onPress={() =>
                  isPro ? setView("subscription") : setShowUpgradeModal(true)
                }
              />

              <MenuRow
                icon="lock"
                title="Segurança da conta"
                subtitle="Alterar e-mail, senha e privacidade"
                onPress={() => setView("security")}
                last
              />
            </Card>

            {/* Grupo 3: Sobre & Legal */}
            <Text style={styles.groupLabel}>Informações legais</Text>
            <Card style={styles.menuCard}>
              <MenuRow
                icon="file"
                title="Política de Privacidade"
                subtitle="LGPD e uso de dados"
                onPress={() => setLegalDoc("privacy")}
              />
              <MenuRow
                icon="file"
                title="Termos de Uso"
                subtitle="Condições da plataforma"
                onPress={() => setLegalDoc("terms")}
                last
              />
            </Card>

            <Button
              title="Sair da conta"
              variant="outline"
              onPress={logout}
              style={{ marginTop: spacing.xl }}
            />
          </>
        )}

        {view === "accounts" && (
          <>
            {loading ? (
              <ActivityIndicator
                size="large"
                color={colors.primary}
                style={{ marginTop: spacing.xxl }}
              />
            ) : (
              <>
                <SectionTitle
                  title="Suas contas"
                  subtitle={
                    isPro
                      ? "Contas ilimitadas no InWallet PRO"
                      : `Plano Gratuito: ${accounts.length}/2 contas`
                  }
                />
                {accounts.length === 0 ? (
                  <Card>
                    <EmptyState
                      icon="wallet"
                      title="Nenhuma conta cadastrada"
                      subtitle="Cadastre sua primeira conta ou carteira abaixo."
                    />
                  </Card>
                ) : (
                  accounts.map((acc) => (
                    <ItemRow
                      key={acc.id}
                      title={acc.name}
                      subtitle={`Saldo atual: ${formatCurrency(acc.balance)}`}
                      editing={editingKey === `acc-${acc.id}`}
                      editValue={editValue}
                      onEditChange={setEditValue}
                      onStartEdit={() => startEdit(`acc-${acc.id}`, acc.name)}
                      onCancelEdit={() => setEditingKey(null)}
                      onSaveEdit={() => saveEdit("accounts", acc.id)}
                      onDelete={() => removeAccount(acc)}
                    />
                  ))
                )}

                <SectionTitle
                  title="Nova conta"
                  subtitle="Adicione uma conta bancária ou carteira"
                />
                <Card>
                  <Field
                    label="Nome da conta"
                    value={newAccName}
                    onChangeText={setNewAccName}
                    placeholder="Ex: Nubank, Inter, Carteira"
                  />
                  <Field
                    label="Saldo inicial (opcional)"
                    value={newAccBalance}
                    onChangeText={(val) =>
                      setNewAccBalance(formatCurrencyInput(val))
                    }
                    placeholder="0,00"
                    keyboardType="number-pad"
                    hint="Definido apenas na criação da conta."
                  />
                  <Button
                    title={
                      !isPro && accounts.length >= 2
                        ? "Limite atingido • Conhecer PRO"
                        : "Cadastrar conta"
                    }
                    onPress={addAccount}
                    loading={saving}
                    style={{ marginTop: spacing.lg }}
                  />
                </Card>
              </>
            )}
          </>
        )}

        {view === "categories" && (
          <>
            {loading ? (
              <ActivityIndicator
                size="large"
                color={colors.primary}
                style={{ marginTop: spacing.xxl }}
              />
            ) : (
              <>
                <SectionTitle
                  title="Despesas"
                  subtitle={`${expenseCats.length} categorias`}
                />
                {expenseCats.length === 0 ? (
                  <Card>
                    <EmptyState
                      icon="transactions"
                      title="Sem categorias de despesa"
                    />
                  </Card>
                ) : (
                  expenseCats.map(renderCategory)
                )}

                <SectionTitle
                  title="Receitas"
                  subtitle={`${incomeCats.length} categorias`}
                />
                {incomeCats.length === 0 ? (
                  <Card>
                    <EmptyState
                      icon="transactions"
                      title="Sem categorias de receita"
                    />
                  </Card>
                ) : (
                  incomeCats.map(renderCategory)
                )}

                <SectionTitle
                  title="Nova categoria"
                  subtitle="Organize seus lançamentos por tipo"
                />
                <Card>
                  <View style={styles.typeRow}>
                    <Chip
                      label="Despesa"
                      active={newCatType === "expense"}
                      onPress={() => setNewCatType("expense")}
                    />
                    <Chip
                      label="Receita"
                      active={newCatType === "income"}
                      onPress={() => setNewCatType("income")}
                    />
                  </View>
                  <Field
                    label="Nome da categoria"
                    value={newCatName}
                    onChangeText={setNewCatName}
                    placeholder="Ex: Alimentação, Transporte, Salário"
                  />
                  <Button
                    title="Cadastrar categoria"
                    onPress={addCategory}
                    loading={saving}
                    style={{ marginTop: spacing.lg }}
                  />
                </Card>
              </>
            )}
          </>
        )}

        {view === "budgets" && (
          <>
            {!isPro ? (
              <Card style={styles.proGateCard}>
                <View style={styles.proGateIcon}>
                  <Icon name="target" size={22} color={colors.primaryLight} />
                </View>
                <Text style={styles.proGateTitle}>
                  Metas de gastos por categoria
                </Text>
                <Text style={styles.proGateDesc}>
                  Defina tetos mensais de despesa e acompanhe alertas visuais no
                  Dashboard. Este recurso faz parte do InWallet PRO.
                </Text>
                <Button
                  title="Conhecer o InWallet PRO"
                  onPress={() => setShowUpgradeModal(true)}
                  style={{ marginTop: spacing.lg, width: "100%" }}
                />
              </Card>
            ) : (
              <>
                <SectionTitle
                  title="Metas ativas"
                  subtitle="Limites mensais configurados"
                />
                {budgets.length === 0 ? (
                  <Card>
                    <EmptyState
                      icon="target"
                      title="Nenhuma meta definida"
                      subtitle="Crie um limite mensal abaixo para acompanhar seus gastos."
                    />
                  </Card>
                ) : (
                  budgets.map((bg) => (
                    <View key={bg.id} style={styles.row}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowTitle}>{bg.category_name}</Text>
                        <Text style={styles.rowSub}>
                          Limite mensal: {formatCurrency(bg.amount)}
                        </Text>
                      </View>
                      <TouchableOpacity
                        onPress={() => removeBudget(bg)}
                        hitSlop={8}
                        style={styles.iconBtn}
                        accessibilityLabel="Remover meta"
                        accessibilityRole="button"
                      >
                        <Icon name="trash" size={14} color={colors.expense} />
                      </TouchableOpacity>
                    </View>
                  ))
                )}

                <SectionTitle
                  title="Definir nova meta"
                  subtitle="Escolha uma categoria de despesa e o teto mensal"
                />
                <Card>
                  <View style={styles.catChips}>
                    {expenseCats.map((cat) => (
                      <Chip
                        key={cat.id}
                        label={cat.name}
                        active={budgetCatId === cat.id}
                        onPress={() => setBudgetCatId(cat.id)}
                      />
                    ))}
                  </View>
                  <Field
                    label="Limite mensal (R$)"
                    value={budgetAmount}
                    onChangeText={(val) =>
                      setBudgetAmount(formatCurrencyInput(val))
                    }
                    placeholder="500,00"
                    keyboardType="number-pad"
                  />
                  <Button
                    title="Salvar meta"
                    onPress={saveBudget}
                    loading={saving}
                    style={{ marginTop: spacing.lg }}
                  />
                </Card>
              </>
            )}
          </>
        )}

        {view === "subscription" && user && (
          <>
            <SectionTitle
              title="Plano atual"
              subtitle="Detalhes da sua assinatura InWallet PRO"
            />
            <Card>
              <Text style={styles.subTitle}>
                InWallet PRO •{" "}
                {user.billing_cycle === "monthly" ? "Mensal" : "Anual"}
              </Text>
              {user.plan_expires_at && (
                <Text style={styles.subDesc}>
                  {user.cancel_at_period_end
                    ? `Cancelamento agendado. Acesso ativo até ${formatDate(
                        user.plan_expires_at.slice(0, 10),
                      )}.`
                    : `Próxima renovação em ${formatDate(
                        user.plan_expires_at.slice(0, 10),
                      )}.`}
                </Text>
              )}

              <View style={styles.subActions}>
                <Button
                  title={
                    user.billing_cycle === "yearly"
                      ? "Mudar para Mensal (R$ 14,90)"
                      : "Mudar para Anual (R$ 119,00)"
                  }
                  variant="outline"
                  loading={managingSub}
                  onPress={() =>
                    handleSwitchPlan(
                      user.billing_cycle === "yearly" ? "monthly" : "yearly",
                    )
                  }
                />
                {!user.cancel_at_period_end && (
                  <Button
                    title="Cancelar renovação automática"
                    variant="ghost"
                    loading={managingSub}
                    onPress={() => handleCancelSubscription(false)}
                  />
                )}
                <Button
                  title="Encerrar PRO imediatamente"
                  variant="danger"
                  loading={managingSub}
                  onPress={() => handleCancelSubscription(true)}
                />
              </View>
            </Card>
          </>
        )}
      </ScrollView>

      <LegalModal doc={legalDoc} onClose={() => setLegalDoc(null)} />
      <UpgradeModal
        visible={showUpgradeModal}
        onClose={() => setShowUpgradeModal(false)}
        onSuccess={() => {
          load();
          onChanged();
        }}
      />
    </Screen>
  );
};

const useStyles = createThemedStyles(({ colors }) => ({
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: 120,
  },
  profileCard: {
    padding: spacing.lg,
    marginBottom: spacing.sm,
  },
  profileRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    color: colors.primaryLight,
    fontSize: 15,
    fontWeight: "700",
  },
  profileNameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  profileName: {
    color: colors.text,
    fontSize: 15.5,
    fontWeight: "700",
  },
  profileEmail: {
    color: colors.textMuted,
    fontSize: 12.5,
    marginTop: 2,
  },
  planBadge: {
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
  planBadgePro: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primaryBorder,
  },
  planBadgeText: {
    color: colors.textMuted,
    fontSize: 10.5,
    fontWeight: "600",
  },
  planBadgeTextPro: {
    color: colors.primaryLight,
  },
  groupLabel: {
    color: colors.textFaint,
    fontSize: 11.5,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.6,
    marginTop: spacing.xl,
    marginBottom: spacing.sm,
    marginLeft: spacing.xs,
  },
  menuCard: {
    padding: 0,
    overflow: "hidden",
  },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  menuRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  menuIconWrap: {
    width: 34,
    height: 34,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  menuTitle: {
    color: colors.text,
    fontSize: 14.5,
    fontWeight: "600",
  },
  menuSubtitle: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 1,
  },
  menuTag: {
    color: colors.textFaint,
    fontSize: 12.5,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  proPill: {
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
  proPillText: {
    color: colors.primaryLight,
    fontSize: 10,
    fontWeight: "700",
  },
  themePills: {
    flexDirection: "row",
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 2,
    gap: 2,
  },
  themePill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
  },
  themePillActive: {
    backgroundColor: colors.primary,
  },
  themePillText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "600",
  },
  themePillTextActive: {
    color: colors.onPrimary,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm,
    gap: spacing.sm,
  },
  rowTitle: {
    color: colors.text,
    fontSize: 14.5,
    fontWeight: "600",
  },
  rowSub: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 2,
  },
  rowBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  rowBadgeText: {
    fontSize: 11,
    fontWeight: "600",
  },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  editActions: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  typeRow: {
    flexDirection: "row",
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  catChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  proGateCard: {
    marginTop: spacing.lg,
    alignItems: "center",
    paddingVertical: spacing.xl,
  },
  proGateIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.md,
  },
  proGateTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "700",
    textAlign: "center",
  },
  proGateDesc: {
    color: colors.textMuted,
    fontSize: 13,
    textAlign: "center",
    marginTop: spacing.xs,
    lineHeight: 19,
  },
  subTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "700",
  },
  subDesc: {
    color: colors.textMuted,
    fontSize: 13,
    marginTop: 4,
    lineHeight: 18,
  },
  subActions: {
    marginTop: spacing.lg,
    gap: spacing.sm,
  },
}));
