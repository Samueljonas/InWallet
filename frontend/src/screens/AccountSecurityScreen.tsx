import React, { useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { api } from "../api/client";
import { useAuth } from "../contexts/AuthContext";
import { createThemedStyles, useTheme } from "../contexts/ThemeContext";
import { Button, Card, Field, Header, Screen, SectionTitle } from "../components/ui";
import { Icon } from "../components/Icon";
import { radius, spacing } from "../theme";
import { extractErrorMessage, notify } from "../utils/format";

interface AccountSecurityScreenProps {
  onGoBack: () => void;
}

export const AccountSecurityScreen: React.FC<AccountSecurityScreenProps> = ({
  onGoBack,
}) => {
  const { user, refreshUser, deleteAccount } = useAuth();
  const { colors } = useTheme();
  const styles = useStyles();

  // Alteração de e-mail
  const [email, setEmail] = useState(user?.email ?? "");
  const [savingEmail, setSavingEmail] = useState(false);

  // Alteração de senha
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);

  // Zona de perigo recolhida por padrão (menos exposta)
  const [showDangerZone, setShowDangerZone] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);

  async function handleUpdateEmail() {
    const trimmed = email.trim().toLowerCase();
    if (!trimmed || !trimmed.includes("@") || !trimmed.includes(".")) {
      notify("E-mail inválido", "Informe um endereço de e-mail válido.", "warning");
      return;
    }
    if (trimmed === (user?.email ?? "").trim().toLowerCase()) {
      notify("Sem alterações", "O e-mail informado já é o seu e-mail atual.", "info");
      return;
    }
    try {
      setSavingEmail(true);
      await api.patch("/accounts/api/v1/auth/me/", { email: trimmed });
      await refreshUser();
      notify("E-mail atualizado", "Seu endereço de e-mail foi salvo com sucesso.", "success");
    } catch (err) {
      notify("Não foi possível atualizar", extractErrorMessage(err), "error");
    } finally {
      setSavingEmail(false);
    }
  }

  async function handleChangePassword() {
    if (!oldPassword || !newPassword) {
      notify("Campos obrigatórios", "Preencha a senha atual e a nova senha.", "warning");
      return;
    }
    if (newPassword.length < 8) {
      notify("Senha curta", "A nova senha deve conter no mínimo 8 caracteres.", "warning");
      return;
    }
    if (newPassword !== confirmNewPassword) {
      notify("Senhas diferentes", "A confirmação da nova senha não coincide.", "warning");
      return;
    }

    try {
      setChangingPassword(true);
      await api.post("/accounts/api/v1/auth/password-change/", {
        old_password: oldPassword,
        new_password: newPassword,
      });
      setOldPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
      notify("Senha atualizada", "Sua senha foi alterada com sucesso.", "success");
    } catch (err) {
      notify("Não foi possível alterar", extractErrorMessage(err), "error");
    } finally {
      setChangingPassword(false);
    }
  }

  async function executeAccountDeletion() {
    try {
      setDeletingAccount(true);
      await deleteAccount();
    } catch (err) {
      setDeletingAccount(false);
      notify(
        "Não foi possível excluir",
        extractErrorMessage(err, "Falha ao concluir a exclusão da conta."),
        "error",
      );
    }
  }

  function handleDeleteAccount() {
    const firstTitle = "Excluir minha conta?";
    const firstMsg =
      "Todos os seus dados pessoais, contas bancárias, categorias, metas e transações serão apagados permanentemente (Art. 18 da LGPD). Deseja continuar?";
    const secondTitle = "Confirmação definitiva";
    const secondMsg =
      "Esta ação é irreversível. Tem certeza absoluta de que deseja excluir permanentemente sua conta?";

    if (Platform.OS === "web") {
      if (window.confirm(`${firstTitle}\n\n${firstMsg}`)) {
        if (window.confirm(`${secondTitle}\n\n${secondMsg}`)) {
          executeAccountDeletion();
        }
      }
      return;
    }

    Alert.alert(firstTitle, firstMsg, [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Continuar",
        style: "destructive",
        onPress: () => {
          Alert.alert(secondTitle, secondMsg, [
            { text: "Cancelar", style: "cancel" },
            {
              text: "Sim, excluir permanentemente",
              style: "destructive",
              onPress: () => executeAccountDeletion(),
            },
          ]);
        },
      },
    ]);
  }

  return (
    <Screen fluid>
      <Header
        title="Segurança da Conta"
        subtitle="E-mail de acesso, senha e privacidade"
        left={
          <TouchableOpacity
            onPress={onGoBack}
            style={styles.backBtn}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Voltar para Ajustes"
          >
            <Icon name="arrow-left" size={16} color={colors.text} />
          </TouchableOpacity>
        }
      />

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* E-mail de Acesso */}
          <SectionTitle
            title="E-mail da conta"
            subtitle="Utilizado para recuperação de senha e avisos da conta"
          />
          <Card>
            <Field
              label="Endereço de e-mail"
              value={email}
              onChangeText={setEmail}
              placeholder="seu@email.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />
            <Button
              title="Salvar novo e-mail"
              onPress={handleUpdateEmail}
              loading={savingEmail}
              style={{ marginTop: spacing.lg }}
            />
          </Card>

          {/* Alterar Senha */}
          <SectionTitle
            title="Alterar senha"
            subtitle="Recomendamos uma senha forte com letras, números e símbolos"
          />
          <Card>
            <Field
              label="Senha atual"
              value={oldPassword}
              onChangeText={setOldPassword}
              placeholder="Digite sua senha atual"
              secure
            />
            <Field
              label="Nova senha"
              value={newPassword}
              onChangeText={setNewPassword}
              placeholder="Mínimo 8 caracteres"
              secure
            />
            <Field
              label="Confirmar nova senha"
              value={confirmNewPassword}
              onChangeText={setConfirmNewPassword}
              placeholder="Repita a nova senha"
              secure
            />
            <Button
              title="Atualizar senha"
              onPress={handleChangePassword}
              loading={changingPassword}
              style={{ marginTop: spacing.lg }}
            />
          </Card>

          {/* Zona de Perigo Recolhida */}
          <View style={styles.dangerWrap}>
            <TouchableOpacity
              style={styles.dangerToggle}
              onPress={() => setShowDangerZone((v) => !v)}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel="Opções de encerramento de conta"
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.dangerToggleTitle}>Encerramento da conta</Text>
                <Text style={styles.dangerToggleSub}>
                  Exclusão definitiva de dados (LGPD)
                </Text>
              </View>
              <Icon
                name={showDangerZone ? "arrow-up" : "arrow-down"}
                size={14}
                color={colors.textFaint}
              />
            </TouchableOpacity>

            {showDangerZone && (
              <View style={styles.dangerBody}>
                <Text style={styles.dangerText}>
                  Ao excluir sua conta, todas as contas bancárias, categorias,
                  transações e metas são removidas de forma imediata e
                  irreversível.
                </Text>
                <Button
                  title="Excluir minha conta permanentemente"
                  variant="danger"
                  loading={deletingAccount}
                  onPress={handleDeleteAccount}
                  style={{ marginTop: spacing.md }}
                />
              </View>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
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
  dangerWrap: {
    marginTop: spacing.xxl,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  dangerToggle: {
    flexDirection: "row",
    alignItems: "center",
    padding: spacing.lg,
    gap: spacing.md,
  },
  dangerToggleTitle: {
    color: colors.textMuted,
    fontSize: 13.5,
    fontWeight: "600",
  },
  dangerToggleSub: {
    color: colors.textFaint,
    fontSize: 12,
    marginTop: 2,
  },
  dangerBody: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
  },
  dangerText: {
    color: colors.textMuted,
    fontSize: 12.5,
    lineHeight: 18,
  },
}));
