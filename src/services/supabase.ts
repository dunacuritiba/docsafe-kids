import { createClient } from '@supabase/supabase-js';
import type { User, DocumentRecord, LGPDLog, UserRole, RedeType } from '../types';

const supabaseUrl =
  import.meta.env.VITE_SUPABASE_URL || 'https://dqrpsaadedsvccpbptea.supabase.co';
const supabaseAnonKey =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  'sb_publishable_A6F94gl5faYtbuYVRb7Prg_L8xATaNG';

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: false,
  },
});

export const USERS_TABLE = 'usuarios-kids';
export const DOCS_TABLE = 'documentos-kids';
export const LOGS_TABLE = 'lgpd-logs-kids';

// ==========================================
// OPERAÇÕES DE USUÁRIOS (usuarios-kids)
// ==========================================

export async function supabaseSaveUser(user: User): Promise<{ success: boolean; error?: string }> {
  try {
    const payload = {
      id: user.id,
      nome: user.nome,
      email: user.email.toLowerCase(),
      data_nascimento: user.dataNascimento || null,
      role: user.role || 'USUARIO',
      password_hash: user.passwordHash,
      password_salt: user.passwordSalt,
      encrypted_telefone: user.encryptedTelefone,
      encrypted_cpf: user.encryptedCpf,
      rede: user.rede,
      foto_url: user.fotoUrl || null,
      lgpd_consent: user.lgpdConsent,
      lgpd_consent_date: user.lgpdConsentDate || new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase.from(USERS_TABLE).upsert(payload, { onConflict: 'id' });

    if (error) {
      console.warn('Erro ao salvar no Supabase usuarios-kids:', error.message);
      return { success: false, error: error.message };
    }
    return { success: true };
  } catch (err: any) {
    console.error('Falha de conexão Supabase usuarios-kids:', err);
    return { success: false, error: err.message || 'Falha de conexão' };
  }
}

export async function supabaseUpdateUserBirthDate(
  userId: string,
  dataNascimento: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await supabase
      .from(USERS_TABLE)
      .update({
        data_nascimento: dataNascimento.trim(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId);

    if (error) {
      console.warn('Erro ao atualizar data de nascimento no Supabase:', error.message);
      return { success: false, error: error.message };
    }
    return { success: true };
  } catch (err: any) {
    console.error('Erro ao atualizar nascimento:', err);
    return { success: false, error: err.message };
  }
}

export async function supabaseUpdateUserRole(
  userId: string,
  role: UserRole
): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await supabase
      .from(USERS_TABLE)
      .update({
        role,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId);

    if (error) {
      console.warn('Erro ao atualizar papel do usuário no Supabase:', error.message);
      return { success: false, error: error.message };
    }
    return { success: true };
  } catch (err: any) {
    console.error('Erro ao atualizar role:', err);
    return { success: false, error: err.message };
  }
}

export async function supabaseUpdateUserByDiacono(
  userId: string,
  updates: {
    nome: string;
    dataNascimento: string;
    rede: RedeType;
    fotoUrl?: string;
    role?: UserRole;
  }
): Promise<{ success: boolean; error?: string }> {
  try {
    const payload: any = {
      nome: updates.nome.trim(),
      data_nascimento: updates.dataNascimento.trim(),
      rede: updates.rede,
      foto_url: updates.fotoUrl || null,
      updated_at: new Date().toISOString(),
    };
    if (updates.role) {
      payload.role = updates.role;
    }

    const { error } = await supabase.from(USERS_TABLE).update(payload).eq('id', userId);
    if (error) {
      console.warn('Erro ao atualizar dados do usuário pelo Diácono no Supabase:', error.message);
      return { success: false, error: error.message };
    }
    return { success: true };
  } catch (err: any) {
    console.error('Falha ao atualizar dados do usuário pelo Diácono:', err);
    return { success: false, error: err.message || 'Erro de conexão com o Supabase' };
  }
}

export async function supabaseGetUserByEmail(email: string): Promise<User | null> {
  try {
    const { data, error } = await supabase
      .from(USERS_TABLE)
      .select('*')
      .eq('email', email.trim().toLowerCase())
      .maybeSingle();

    if (error || !data) {
      return null;
    }

    return {
      id: data.id,
      nome: data.nome,
      email: data.email,
      dataNascimento: data.data_nascimento || '',
      role: (data.role as UserRole) || 'USUARIO',
      passwordHash: data.password_hash,
      passwordSalt: data.password_salt,
      telefone: '', // Descriptografado localmente com a chave
      cpf: '', // Descriptografado localmente com a chave
      encryptedTelefone: data.encrypted_telefone,
      encryptedCpf: data.encrypted_cpf,
      rede: data.rede,
      fotoUrl: data.foto_url || undefined,
      lgpdConsent: data.lgpd_consent,
      lgpdConsentDate: data.lgpd_consent_date,
      createdAt: data.created_at,
    };
  } catch (err) {
    console.error('Erro ao buscar usuário no Supabase:', err);
    return null;
  }
}

export async function supabaseGetAllUsers(): Promise<User[]> {
  try {
    const { data, error } = await supabase
      .from(USERS_TABLE)
      .select('id, nome, email, data_nascimento, role, rede, foto_url, created_at, encrypted_telefone, encrypted_cpf, lgpd_consent, lgpd_consent_date')
      .order('nome');
    if (error || !data) return [];

    return data.map((d: any) => ({
      id: d.id,
      nome: d.nome,
      email: d.email,
      dataNascimento: d.data_nascimento || '',
      role: (d.role as UserRole) || 'USUARIO',
      passwordHash: '',
      passwordSalt: '',
      telefone: '',
      cpf: '',
      encryptedTelefone: d.encrypted_telefone,
      encryptedCpf: d.encrypted_cpf,
      rede: d.rede,
      fotoUrl: d.foto_url || undefined,
      lgpdConsent: d.lgpd_consent,
      lgpdConsentDate: d.lgpd_consent_date,
      createdAt: d.created_at,
    }));
  } catch (err) {
    console.error('Erro ao listar todos os usuários:', err);
    return [];
  }
}

export async function supabaseDeleteUser(userId: string): Promise<void> {
  try {
    await supabase.from(USERS_TABLE).delete().eq('id', userId);
  } catch (err) {
    console.error('Erro ao excluir usuário no Supabase:', err);
  }
}

// ==========================================
// OPERAÇÕES DE CERTIDÕES (documentos-kids)
// ==========================================

export async function supabaseSaveDocument(doc: DocumentRecord): Promise<void> {
  try {
    const payload = {
      id: doc.id,
      user_id: doc.userId,
      titulo: doc.titulo,
      tipo: doc.tipo,
      numero_documento: doc.numeroDocumento || null,
      encrypted_numero_documento: doc.encryptedNumeroDocumento,
      orgao_emissor: doc.orgaoEmissor || 'Polícia Federal - ePol/SINIC',
      data_emissao: doc.dataEmissao || null,
      data_validade: doc.dataValidade || null,
      observacoes: doc.observacoes || null,
      arquivo_url: doc.arquivoUrl || null,
      encrypted_arquivo_url: doc.encryptedArquivoUrl || null,
      nome_arquivo: doc.nomeArquivo || null,
      tamanho_arquivo: doc.tamanhoArquivo || null,
      tipo_arquivo: doc.tipoArquivo || null,
      is_sensivel: doc.isSensivel ?? true,
      nome_extraido: doc.nomeExtraido || null,
      data_nascimento_extraida: doc.dataNascimentoExtraida || null,
      cpf_extraido: doc.cpfExtraido || null,
      data_expedicao: doc.dataEmissao || null,
      status_validacao: doc.statusValidacao || 'PENDENTE',
      dias_restantes_validade: doc.diasRestantesValidade,
      constata_antecedentes: doc.constataAntecedentes,
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase.from(DOCS_TABLE).upsert(payload, { onConflict: 'id' });
    if (error) {
      console.warn('Erro ao salvar documento no Supabase:', error.message);
    }
  } catch (err) {
    console.error('Falha de conexão ao salvar documento:', err);
  }
}

export async function supabaseGetDocuments(userId: string): Promise<DocumentRecord[]> {
  try {
    const { data, error } = await supabase
      .from(DOCS_TABLE)
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error || !data) {
      return [];
    }

    return data.map((d: any) => ({
      id: d.id,
      userId: d.user_id,
      titulo: d.titulo,
      tipo: 'CERTIDAO_ANTECEDENTES',
      numeroDocumento: d.numero_documento || '',
      encryptedNumeroDocumento: d.encrypted_numero_documento,
      orgaoEmissor: d.orgao_emissor || 'Polícia Federal',
      dataEmissao: d.data_emissao || d.data_expedicao || '',
      dataValidade: d.data_validade || '',
      diasRestantesValidade: d.dias_restantes_validade ?? 0,
      observacoes: d.observacoes || undefined,
      arquivoUrl: d.arquivo_url || undefined,
      encryptedArquivoUrl: d.encrypted_arquivo_url || undefined,
      nomeArquivo: d.nome_arquivo || undefined,
      tamanhoArquivo: d.tamanho_arquivo ? Number(d.tamanho_arquivo) : undefined,
      tipoArquivo: d.tipo_arquivo || undefined,
      isSensivel: d.is_sensivel,
      nomeExtraido: d.nome_extraido || undefined,
      dataNascimentoExtraida: d.data_nascimento_extraida || undefined,
      cpfExtraido: d.cpf_extraido || undefined,
      constataAntecedentes: d.constata_antecedentes ?? false,
      statusValidacao: d.status_validacao || 'PENDENTE',
      divergencias: [],
      criadoEm: d.created_at,
      atualizadoEm: d.updated_at,
    }));
  } catch (err) {
    console.error('Erro ao buscar documentos no Supabase:', err);
    return [];
  }
}

// Busca todos os documentos do sistema vinculados aos respectivos usuários para visão do Diácono
export async function supabaseGetAllDocumentsForDiacono(): Promise<DocumentRecord[]> {
  try {
    const [docsRes, usersRes] = await Promise.all([
      supabase.from(DOCS_TABLE).select('*').order('created_at', { ascending: false }),
      supabase.from(USERS_TABLE).select('id, nome, email, rede, data_nascimento, foto_url'),
    ]);

    if (docsRes.error || !docsRes.data) return [];

    const usersMap = new Map<string, any>();
    if (usersRes.data) {
      usersRes.data.forEach((u: any) => {
        usersMap.set(u.id, u);
      });
    }

    return docsRes.data.map((d: any) => {
      const u = usersMap.get(d.user_id);
      return {
        id: d.id,
        userId: d.user_id,
        titulo: d.titulo || 'Certidão de Antecedentes Criminais',
        tipo: 'CERTIDAO_ANTECEDENTES',
        numeroDocumento: d.numero_documento || '',
        encryptedNumeroDocumento: d.encrypted_numero_documento,
        orgaoEmissor: d.orgao_emissor || 'Polícia Federal - ePol/SINIC',
        dataEmissao: d.data_emissao || d.data_expedicao || '',
        dataValidade: d.data_validade || '',
        diasRestantesValidade: d.dias_restantes_validade ?? 0,
        observacoes: d.observacoes || undefined,
        arquivoUrl: d.arquivo_url || undefined,
        encryptedArquivoUrl: d.encrypted_arquivo_url || undefined,
        nomeArquivo: d.nome_arquivo || undefined,
        tamanhoArquivo: d.tamanho_arquivo ? Number(d.tamanho_arquivo) : undefined,
        tipoArquivo: d.tipo_arquivo || undefined,
        isSensivel: d.is_sensivel,
        nomeExtraido: d.nome_extraido || undefined,
        dataNascimentoExtraida: d.data_nascimento_extraida || undefined,
        cpfExtraido: d.cpf_extraido || undefined,
        constataAntecedentes: d.constata_antecedentes ?? false,
        statusValidacao: d.status_validacao || 'PENDENTE',
        divergencias: [],
        userNome: u ? u.nome : 'Usuário Não Encontrado',
        userEmail: u ? u.email : '',
        userRede: u ? u.rede : undefined,
        userDataNascimento: u ? u.data_nascimento : undefined,
        userFotoUrl: u ? u.foto_url : undefined,
        criadoEm: d.created_at,
        atualizadoEm: d.updated_at,
      };
    });
  } catch (err) {
    console.error('Erro ao buscar todos os documentos para o Diácono:', err);
    return [];
  }
}

export async function supabaseDeleteDocument(docId: string): Promise<void> {
  try {
    await supabase.from(DOCS_TABLE).delete().eq('id', docId);
  } catch (err) {
    console.error('Erro ao deletar documento no Supabase:', err);
  }
}

// ==========================================
// OPERAÇÕES DE LOGS LGPD (lgpd-logs-kids)
// ==========================================

export async function supabaseAddLgpdLog(log: LGPDLog): Promise<void> {
  try {
    await supabase.from(LOGS_TABLE).insert({
      id: log.id,
      user_id: log.userId,
      operacao: log.operacao,
      detalhes: log.detalhes,
      timestamp: log.timestamp,
    });
  } catch (err) {
    console.error('Erro ao registrar log no Supabase:', err);
  }
}

// ==========================================
// OPERAÇÃO DE ENVIO PÚBLICO (/upload)
// ==========================================

export interface PublicUploadPayload {
  nome: string;
  cpf: string;
  dataNascimento: string;
  telefone?: string;
  email?: string;
  rede: RedeType;
  numeroCertidao: string;
  dataExpedicao: string;
  dataValidade: string;
  diasRestantes: number;
  constataAntecedentes: boolean;
  statusValidacao: string;
  nomeArquivo?: string;
  tipoArquivo?: string;
  tamanhoArquivo?: number;
  arquivoUrl?: string;
}

export async function supabaseSubmitPublicUpload(payload: PublicUploadPayload): Promise<{
  success: boolean;
  userId?: string;
  docId?: string;
  error?: string;
}> {
  try {
    const cleanCpf = (payload.cpf || '').replace(/\D/g, '');
    const cleanEmail = payload.email?.trim().toLowerCase();
    let userId = '';

    // 1. Tentar localizar usuário existente por CPF ou E-mail
    if (payload.cpf) {
      const { data: userByCpf } = await supabase
        .from(USERS_TABLE)
        .select('*')
        .eq('cpf', payload.cpf)
        .maybeSingle();

      if (userByCpf) {
        userId = userByCpf.id;
      }
    }

    if (!userId && cleanEmail) {
      const { data: userByEmail } = await supabase
        .from(USERS_TABLE)
        .select('*')
        .eq('email', cleanEmail)
        .maybeSingle();

      if (userByEmail) {
        userId = userByEmail.id;
      }
    }

    // 2. Se o usuário já existe, atualiza os dados faltantes
    if (userId) {
      const updates: any = {
        updated_at: new Date().toISOString(),
      };
      if (payload.nome) updates.nome = payload.nome.trim();
      if (payload.cpf) updates.cpf = payload.cpf;
      if (payload.dataNascimento) updates.data_nascimento = payload.dataNascimento;
      if (payload.telefone) updates.telefone = payload.telefone;
      if (payload.rede) updates.rede = payload.rede;

      await supabase.from(USERS_TABLE).update(updates).eq('id', userId);
    } else {
      // 3. Se não existe, cria novo registro de usuário na tabela usuarios-kids
      const randomSuffix = Math.random().toString(36).substring(2, 8);
      userId = `usr_${Date.now()}_${randomSuffix}`;
      const userEmail = cleanEmail || `${cleanCpf || randomSuffix}@docsafe.kids`;

      const newUserPayload = {
        id: userId,
        nome: payload.nome.trim() || 'Voluntário',
        email: userEmail,
        data_nascimento: payload.dataNascimento || null,
        cpf: payload.cpf || null,
        telefone: payload.telefone || null,
        role: 'USUARIO',
        rede: payload.rede || 'AMARELA',
        lgpd_consent: true,
        lgpd_consent_date: new Date().toISOString(),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      const { error: userError } = await supabase.from(USERS_TABLE).insert(newUserPayload);
      if (userError) {
        console.error('Erro ao criar usuário a partir do upload:', userError);
        return { success: false, error: userError.message };
      }
    }

    // 4. Inserir documento na tabela documentos-kids vinculado ao usuário
    const docId = `cert_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
    const docPayload = {
      id: docId,
      user_id: userId,
      titulo: 'Certidão de Antecedentes Criminais',
      tipo: 'CERTIDAO_ANTECEDENTES',
      numero_documento: payload.numeroCertidao || null,
      encrypted_numero_documento: payload.numeroCertidao || null,
      orgao_emissor: 'Polícia Federal - ePol/SINIC',
      data_emissao: payload.dataExpedicao || null,
      data_validade: payload.dataValidade || null,
      dias_restantes_validade: payload.diasRestantes ?? 90,
      arquivo_url: payload.arquivoUrl || null,
      nome_arquivo: payload.nomeArquivo || 'certidao_antecedentes',
      tamanho_arquivo: payload.tamanhoArquivo || null,
      tipo_arquivo: payload.tipoArquivo || 'application/pdf',
      is_sensivel: true,
      nome_extraido: payload.nome || null,
      data_nascimento_extraida: payload.dataNascimento || null,
      cpf_extraido: payload.cpf || null,
      data_expedicao: payload.dataExpedicao || null,
      status_validacao: payload.statusValidacao || 'APROVADO',
      constata_antecedentes: payload.constataAntecedentes ?? false,
      observacoes: 'Enviada através da tela pública /upload com extração automática.',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const { error: docError } = await supabase.from(DOCS_TABLE).insert(docPayload);
    if (docError) {
      console.error('Erro ao salvar documento extraído:', docError);
      return { success: false, error: docError.message };
    }

    // 5. Registrar log de auditoria LGPD
    await supabase.from(LOGS_TABLE).insert({
      id: `log_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
      user_id: userId,
      operacao: 'ENVIO_PUBLICO_UPLOAD',
      detalhes: `Certidão nº ${payload.numeroCertidao || 'S/N'} do titular ${payload.nome} persistida com sucesso via /upload.`,
      timestamp: new Date().toISOString(),
    });

    return { success: true, userId, docId };
  } catch (err: any) {
    console.error('Falha geral no envio público /upload:', err);
    return { success: false, error: err.message || 'Erro inesperado ao salvar certidão.' };
  }
}
