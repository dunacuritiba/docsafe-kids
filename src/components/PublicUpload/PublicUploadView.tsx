import React, { useState } from 'react';
import {
  FileText,
  Upload,
  Camera,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  RefreshCw,
  Trash2,
  Calendar,
  Lock,
  ArrowLeft,
  User,
  Phone,
  Mail,
  Network,
  CreditCard,
  Send,
} from 'lucide-react';
import { REDES_DISPONIVEIS, type RedeType } from '../../types';
import { maskPhone, maskCPF, validateCPF, formatFileSize } from '../../utils/masks';
import { extractTextFromPdf, extractTextFromImage, parseCertidaoText, calculateValidade90Dias, normalizeDate } from '../../utils/certidaoParser';
import { supabaseSubmitPublicUpload } from '../../services/supabase';
import { CameraModal } from '../CameraModal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';

interface PublicUploadViewProps {
  onGoHome?: () => void;
  onGoLogin?: () => void;
}

export const PublicUploadView: React.FC<PublicUploadViewProps> = ({ onGoHome, onGoLogin }) => {
  // Estados de arquivo e leitura
  const [arquivoUrl, setArquivoUrl] = useState<string | undefined>(undefined);
  const [nomeArquivo, setNomeArquivo] = useState<string | undefined>(undefined);
  const [tamanhoArquivo, setTamanhoArquivo] = useState<number | undefined>(undefined);
  const [tipoArquivo, setTipoArquivo] = useState<string | undefined>(undefined);

  // Estados de análise OCR / PDF
  const [isScanning, setIsScanning] = useState(false);
  const [scanStatusMessage, setScanStatusMessage] = useState('Analisando documento...');
  const [scanCompleted, setScanCompleted] = useState(false);

  // Campos extraídos do documento
  const [nome, setNome] = useState('');
  const [cpf, setCpf] = useState('');
  const [dataNascimento, setDataNascimento] = useState('');
  const [numeroCertidao, setNumeroCertidao] = useState('');
  const [dataExpedicao, setDataExpedicao] = useState('');
  const [dataValidade, setDataValidade] = useState('');
  const [diasRestantes, setDiasRestantes] = useState(90);
  const [statusValidacao, setStatusValidacao] = useState<'APROVADO' | 'DIVERGENTE' | 'EXPIRADO'>('APROVADO');
  const [constataAntecedentes, setConstataAntecedentes] = useState(false);

  // Dados adicionais do voluntário/membro
  const [rede, setRede] = useState<RedeType>('AMARELA');
  const [telefone, setTelefone] = useState('');
  const [email, setEmail] = useState('');
  const [lgpdConsent, setLgpdConsent] = useState(true);

  // Estados de UI e envio
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successSubmitted, setSuccessSubmitted] = useState(false);
  const [submittedSummary, setSubmittedSummary] = useState<any>(null);

  // Recalcular validade quando data de expedição mudar
  const handleExpedicaoChange = (val: string) => {
    setDataExpedicao(val);
    if (val) {
      const { dataValidadeStr, diasRestantes: dias, isExpirada } = calculateValidade90Dias(val);
      setDataValidade(dataValidadeStr);
      setDiasRestantes(dias);
      if (isExpirada) {
        setStatusValidacao('EXPIRADO');
      }
    }
  };

  // Processa o texto extraído da certidão (seja PDF ou OCR de imagem)
  const processDocumentText = (rawText: string) => {
    if (!rawText.trim()) return;

    const parsed = parseCertidaoText(rawText);

    if (parsed.nome) setNome(parsed.nome);
    if (parsed.cpf) setCpf(maskCPF(parsed.cpf));
    if (parsed.dataNascimento) setDataNascimento(normalizeDate(parsed.dataNascimento));
    if (parsed.numeroCertidao) setNumeroCertidao(parsed.numeroCertidao);
    if (parsed.dataExpedicao) {
      setDataExpedicao(parsed.dataExpedicao);
      setDataValidade(parsed.dataValidade);
      setDiasRestantes(parsed.diasRestantes);
    }
    setConstataAntecedentes(parsed.constataAntecedentes);
    setStatusValidacao(parsed.statusValidacao as any);
    setScanCompleted(true);
  };

  // Upload de arquivo pelo input
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 20 * 1024 * 1024) {
      setErrorMessage('O arquivo deve ter no máximo 20MB.');
      return;
    }

    setNomeArquivo(file.name);
    setTamanhoArquivo(file.size);
    setTipoArquivo(file.type || 'image/jpeg');
    setIsScanning(true);
    setScanCompleted(false);
    setErrorMessage(null);

    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

    if (isPdf) {
      setScanStatusMessage('Extraindo camada de texto do PDF da certidão...');
      try {
        const dataUrlPromise = new Promise<string>((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve(r.result as string);
          r.onerror = reject;
          r.readAsDataURL(file);
        });

        const bufferPromise = file.arrayBuffer();
        const [dataUrl, buffer] = await Promise.all([dataUrlPromise, bufferPromise]);

        setArquivoUrl(dataUrl);

        const extractedText = await extractTextFromPdf(buffer);
        processDocumentText(extractedText);
      } catch (err: any) {
        console.warn('Erro ao ler PDF:', err);
        setErrorMessage('Não foi possível ler o texto do PDF automaticamente. Por favor, confira os campos abaixo.');
        setScanCompleted(true);
      } finally {
        setIsScanning(false);
      }
    } else {
      // Foto ou captura de tela (JPG, JPEG, PNG, WEBP)
      setScanStatusMessage('Carregando foto/printscreen da certidão...');
      const reader = new FileReader();
      reader.onload = async () => {
        const dataUrl = reader.result as string;
        setArquivoUrl(dataUrl);
        try {
          const text = await extractTextFromImage(dataUrl, (status) => {
            setScanStatusMessage(status);
          });
          processDocumentText(text);
        } catch (err: any) {
          console.warn('Erro no OCR:', err);
          setErrorMessage('O OCR não conseguiu ler todos os textos da imagem. Por favor, confirme os campos abaixo.');
          setScanCompleted(true);
        } finally {
          setIsScanning(false);
        }
      };
      reader.onerror = () => {
        setIsScanning(false);
        setErrorMessage('Falha ao abrir a imagem.');
      };
      reader.readAsDataURL(file);
    }
  };

  // Captura direta via câmera
  const handleCameraCapture = async (imageDataUrl: string) => {
    setArquivoUrl(imageDataUrl);
    setNomeArquivo(`foto_certidao_${Date.now()}.jpg`);
    setTamanhoArquivo(Math.round((imageDataUrl.length * 3) / 4));
    setTipoArquivo('image/jpeg');

    setIsScanning(true);
    setScanCompleted(false);
    setErrorMessage(null);
    setScanStatusMessage('Processando e lendo foto da certidão com OCR...');

    try {
      const text = await extractTextFromImage(imageDataUrl, (status) => {
        setScanStatusMessage(status);
      });
      processDocumentText(text);
    } catch (err) {
      console.warn('Erro no OCR da câmera:', err);
      setErrorMessage('Não foi possível extrair o texto automaticamente da foto. Confira os campos abaixo.');
      setScanCompleted(true);
    } finally {
      setIsScanning(false);
    }
  };

  // Envio final para persistência no banco
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!arquivoUrl) {
      setErrorMessage('Por favor, anexe o arquivo (PDF ou Foto/Printscreen) da sua Certidão de Antecedentes.');
      return;
    }

    if (!nome.trim()) {
      setErrorMessage('Por favor, informe ou confirme o Nome Completo do Titular.');
      return;
    }

    if (!numeroCertidao.trim()) {
      setErrorMessage('Por favor, informe o Número da Certidão.');
      return;
    }

    if (!dataExpedicao.trim()) {
      setErrorMessage('Por favor, informe a Data de Expedição indicada na certidão.');
      return;
    }

    if (cpf && !validateCPF(cpf)) {
      setErrorMessage('O CPF informado é inválido. Por favor, verifique os dígitos.');
      return;
    }

    if (!lgpdConsent) {
      setErrorMessage('É necessário aceitar os termos de consentimento LGPD para continuar.');
      return;
    }

    setIsSubmitting(true);

    try {
      const result = await supabaseSubmitPublicUpload({
        nome: nome.trim(),
        cpf: cpf.trim(),
        dataNascimento: dataNascimento.trim(),
        telefone: telefone.trim(),
        email: email.trim() || undefined,
        rede,
        numeroCertidao: numeroCertidao.trim(),
        dataExpedicao: dataExpedicao.trim(),
        dataValidade: dataValidade.trim(),
        diasRestantes,
        constataAntecedentes,
        statusValidacao: statusValidacao || 'APROVADO',
        nomeArquivo,
        tipoArquivo,
        tamanhoArquivo,
        arquivoUrl,
      });

      if (result.success) {
        setSubmittedSummary({
          nome: nome.trim(),
          cpf: cpf.trim(),
          numeroCertidao: numeroCertidao.trim(),
          dataExpedicao: dataExpedicao.trim(),
          dataValidade: dataValidade.trim(),
          diasRestantes,
          rede,
        });
        setSuccessSubmitted(true);
      } else {
        setErrorMessage(result.error || 'Não foi possível salvar os dados no Supabase. Tente novamente.');
      }
    } catch (err: any) {
      console.error('Falha no envio público:', err);
      setErrorMessage(err.message || 'Falha de conexão com o banco de dados.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Reiniciar formulário para enviar outra certidão
  const handleReset = () => {
    setArquivoUrl(undefined);
    setNomeArquivo(undefined);
    setTamanhoArquivo(undefined);
    setTipoArquivo(undefined);
    setNome('');
    setCpf('');
    setDataNascimento('');
    setNumeroCertidao('');
    setDataExpedicao('');
    setDataValidade('');
    setDiasRestantes(90);
    setStatusValidacao('APROVADO');
    setConstataAntecedentes(false);
    setScanCompleted(false);
    setSuccessSubmitted(false);
    setSubmittedSummary(null);
    setErrorMessage(null);
  };

  // TELA DE SUCESSO APÓS PERSISTÊNCIA
  if (successSubmitted) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-between p-4 sm:p-6 lg:p-8">
        <header className="max-w-4xl w-full mx-auto flex items-center justify-between py-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center text-primary-foreground shadow-xs">
              <ShieldCheck className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <span className="font-extrabold text-foreground text-lg tracking-tight">DocSafe</span>
              <Badge variant="secondary" className="ml-1.5 text-xs font-bold uppercase py-0.5 px-2">
                Kids
              </Badge>
            </div>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={onGoLogin || onGoHome}
            className="text-xs font-semibold gap-1.5"
          >
            <Lock className="w-3.5 h-3.5" />
            Acessar Sistema
          </Button>
        </header>

        <main className="max-w-2xl w-full mx-auto my-auto py-6">
          <Card className="border-emerald-200/80 shadow-md bg-white text-center p-6 sm:p-8">
            <div className="w-16 h-16 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center mx-auto mb-4">
              <CheckCircle2 className="w-9 h-9" />
            </div>

            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Certidão Registrada com Sucesso!
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-1.5 max-w-md mx-auto">
              Os dados da sua Certidão de Antecedentes Criminais foram extraídos, validados e persistidos com segurança no banco de dados.
            </p>

            {/* Resumo dos Dados Gravados */}
            <div className="mt-6 p-4 bg-slate-50 border border-slate-200 rounded-xl text-left space-y-2 text-xs sm:text-sm">
              <div className="flex items-center justify-between py-1 border-b border-slate-200/60">
                <span className="text-slate-500 font-medium">Titular do Documento:</span>
                <span className="font-bold text-slate-800">{submittedSummary?.nome}</span>
              </div>
              {submittedSummary?.cpf && (
                <div className="flex items-center justify-between py-1 border-b border-slate-200/60">
                  <span className="text-slate-500 font-medium">CPF do Titular:</span>
                  <span className="font-semibold text-slate-800 font-mono">{submittedSummary?.cpf}</span>
                </div>
              )}
              <div className="flex items-center justify-between py-1 border-b border-slate-200/60">
                <span className="text-slate-500 font-medium">Número da Certidão:</span>
                <span className="font-semibold text-slate-800 font-mono">{submittedSummary?.numeroCertidao}</span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-200/60">
                <span className="text-slate-500 font-medium">Data de Expedição:</span>
                <span className="font-semibold text-slate-800">{submittedSummary?.dataExpedicao}</span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-200/60">
                <span className="text-slate-500 font-medium">Validade Legal (90 Dias):</span>
                <span className="font-bold text-emerald-700">
                  {submittedSummary?.dataValidade} ({submittedSummary?.diasRestantes} dias restantes)
                </span>
              </div>
              <div className="flex items-center justify-between py-1">
                <span className="text-slate-500 font-medium">Rede Ministerial:</span>
                <Badge variant="outline" className="font-bold text-xs uppercase">
                  {submittedSummary?.rede}
                </Badge>
              </div>
            </div>

            <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
              <Button
                variant="default"
                size="default"
                onClick={handleReset}
                className="w-full sm:w-auto font-semibold gap-2 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                Enviar Outra Certidão
              </Button>
              <Button
                variant="outline"
                size="default"
                onClick={onGoLogin || onGoHome}
                className="w-full sm:w-auto font-semibold gap-2 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Ir para o Início / Login
              </Button>
            </div>
          </Card>
        </main>

        <footer className="max-w-4xl w-full mx-auto py-3 text-center text-xs text-slate-400">
          DocSafe LGPD • Conformidade com a Lei 13.709/2018 • Armazenamento Criptografado
        </footer>
      </div>
    );
  }

  // TELA PRINCIPAL DE UPLOAD DIRETO (/upload)
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between p-3 sm:p-6 lg:p-8">
      {/* Header Superior */}
      <header className="max-w-4xl w-full mx-auto flex items-center justify-between py-2 sm:py-3 border-b border-slate-200/70">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center text-primary-foreground shadow-xs">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-extrabold text-foreground text-lg tracking-tight">DocSafe</span>
              <Badge variant="secondary" className="text-xs font-bold uppercase py-0.5 px-2">
                /upload
              </Badge>
            </div>
            <p className="text-xs text-slate-400 hidden sm:block">Envio direto de Certidão de Antecedentes</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onGoHome && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onGoHome}
              className="text-xs font-semibold gap-1.5 text-slate-600 hover:text-slate-900"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Início
            </Button>
          )}
          {onGoLogin && (
            <Button
              variant="outline"
              size="sm"
              onClick={onGoLogin}
              className="text-xs font-semibold gap-1.5"
            >
              <Lock className="w-3.5 h-3.5" />
              Entrar
            </Button>
          )}
        </div>
      </header>

      {/* Conteúdo Central */}
      <main className="max-w-4xl w-full mx-auto py-6 sm:py-8">
        <div className="text-center max-w-2xl mx-auto mb-6 sm:mb-8">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold mb-2.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            Leitura Automática Inteligente (PDF e Imagens)
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Envio de Certidão de Antecedentes Criminais
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-2">
            Anexe o arquivo (PDF, foto da câmera ou printscreen) da sua certidão. O sistema analisa e extrai o <strong>Nome</strong>, <strong>Documento</strong> e <strong>Validade</strong> automaticamente para salvar no banco de dados.
          </p>
        </div>

        {errorMessage && (
          <div className="mb-6 p-4 bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm rounded-xl flex items-start gap-3 shadow-xs">
            <AlertCircle className="w-4 h-4 mt-0.5 text-rose-600 flex-shrink-0" />
            <div>
              <p className="font-bold">Atenção</p>
              <p className="mt-0.5">{errorMessage}</p>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* 1. SELEÇÃO DO ARQUIVO DA CERTIDÃO */}
          <Card className="border-slate-200 shadow-xs bg-white overflow-hidden">
            <CardHeader className="bg-slate-50/70 border-b border-slate-100 py-3.5 px-4 sm:px-6">
              <CardTitle className="text-sm sm:text-base font-bold flex items-center gap-2 text-slate-800">
                <FileText className="w-4 h-4 text-blue-600" />
                1. Anexar o Documento da Certidão (PDF ou Foto/Printscreen)
              </CardTitle>
              <CardDescription className="text-xs text-slate-500">
                Formatos aceitos: PDF, JPG, JPEG, PNG, WEBP (tamanho máximo de 20MB)
              </CardDescription>
            </CardHeader>

            <CardContent className="p-4 sm:p-6">
              {isScanning ? (
                <div className="py-10 text-center flex flex-col items-center justify-center">
                  <RefreshCw className="w-8 h-8 text-blue-600 animate-spin mb-3" />
                  <p className="text-sm sm:text-base font-bold text-slate-800">{scanStatusMessage}</p>
                  <p className="text-xs text-slate-400 mt-1">
                    Analisando autenticidade, nome, número e calculando validade de 90 dias...
                  </p>
                </div>
              ) : arquivoUrl ? (
                <div className="flex items-center justify-between p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                  <div className="flex items-center gap-3 overflow-hidden text-left">
                    {arquivoUrl.startsWith('data:image') ? (
                      <img
                        src={arquivoUrl}
                        alt="Prévia do Documento"
                        className="w-14 h-14 rounded-lg object-cover border border-slate-200 flex-shrink-0"
                      />
                    ) : (
                      <div className="w-14 h-14 bg-blue-50 text-blue-700 rounded-lg flex items-center justify-center flex-shrink-0">
                        <FileText className="w-7 h-7" />
                      </div>
                    )}
                    <div className="truncate">
                      <p className="text-sm font-bold text-slate-800 truncate">
                        {nomeArquivo || 'Certidão Anexada'}
                      </p>
                      <p className="text-xs text-emerald-600 font-medium flex items-center gap-1 mt-0.5">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {tamanhoArquivo ? formatFileSize(tamanhoArquivo) : 'Arquivo pronto'} • Análise Concluída
                      </p>
                    </div>
                  </div>

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setArquivoUrl(undefined);
                      setNomeArquivo(undefined);
                      setScanCompleted(false);
                    }}
                    className="text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg p-2"
                    title="Trocar arquivo"
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              ) : (
                <div className="border-2 border-dashed border-slate-300 hover:border-slate-400 rounded-2xl p-6 sm:p-10 text-center bg-slate-50/50 transition-colors">
                  <div className="w-12 h-12 bg-white text-slate-700 rounded-2xl flex items-center justify-center mx-auto mb-3 shadow-xs border border-slate-200">
                    <Upload className="w-6 h-6 text-blue-600" />
                  </div>
                  <p className="text-sm font-bold text-slate-800">
                    Clique para selecionar ou arraste o arquivo da sua certidão
                  </p>
                  <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                    Pode ser o arquivo PDF original baixado do portal da Polícia Federal ou um print/foto legível do seu celular.
                  </p>

                  <div className="mt-5 flex flex-col sm:flex-row items-center justify-center gap-3">
                    <Button
                      asChild
                      size="default"
                      className="w-full sm:w-auto font-semibold gap-2 cursor-pointer h-11 sm:h-10 px-5"
                    >
                      <label>
                        <Upload className="w-4 h-4" />
                        Selecionar Arquivo (PDF / Foto)
                        <input
                          type="file"
                          accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp,image/*"
                          onChange={handleFileUpload}
                          className="hidden"
                        />
                      </label>
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="default"
                      onClick={() => setIsCameraOpen(true)}
                      className="w-full sm:w-auto font-semibold gap-2 h-11 sm:h-10 px-5 cursor-pointer"
                    >
                      <Camera className="w-4 h-4 text-slate-600" />
                      Tirar Foto com a Câmera
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* 2. DADOS EXTRAÍDOS DO DOCUMENTO (CONFIRMAÇÃO) */}
          <Card className="border-slate-200 shadow-xs bg-white overflow-hidden">
            <CardHeader className="bg-slate-50/70 border-b border-slate-100 py-3.5 px-4 sm:px-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-sm sm:text-base font-bold flex items-center gap-2 text-slate-800">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    2. Dados Identificados na Certidão
                  </CardTitle>
                  <CardDescription className="text-xs text-slate-500">
                    Confira as informações extraídas automaticamente pelo sistema. Caso necessário, faça ajustes.
                  </CardDescription>
                </div>

                {scanCompleted && (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold w-fit bg-emerald-100 text-emerald-800">
                    ✓ Validação de 90 Dias Ativa
                  </span>
                )}
              </div>
            </CardHeader>

            <CardContent className="p-4 sm:p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Nome do Titular */}
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs sm:text-sm font-semibold flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-slate-600" />
                    Nome Completo do Titular <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    type="text"
                    required
                    placeholder="Nome extraído da certidão"
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    className="h-11 sm:h-10 text-sm font-medium"
                  />
                </div>

                {/* CPF */}
                <div className="space-y-1.5">
                  <Label className="text-xs sm:text-sm font-semibold flex items-center gap-1.5">
                    <CreditCard className="w-3.5 h-3.5 text-slate-600" />
                    CPF do Titular
                  </Label>
                  <Input
                    type="text"
                    placeholder="000.000.000-00"
                    value={cpf}
                    onChange={(e) => setCpf(maskCPF(e.target.value))}
                    className="h-11 sm:h-10 text-sm font-mono"
                  />
                </div>

                {/* Data de Nascimento */}
                <div className="space-y-1.5">
                  <Label className="text-xs sm:text-sm font-semibold flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-slate-600" />
                    Data de Nascimento
                  </Label>
                  <Input
                    type="text"
                    placeholder="DD/MM/AAAA"
                    value={dataNascimento}
                    onChange={(e) => setDataNascimento(e.target.value)}
                    className="h-11 sm:h-10 text-sm"
                  />
                </div>

                {/* Número da Certidão */}
                <div className="space-y-1.5">
                  <Label className="text-xs sm:text-sm font-semibold flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-slate-600" />
                    Número da Certidão <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    type="text"
                    required
                    placeholder="Ex: 216624002026"
                    value={numeroCertidao}
                    onChange={(e) => setNumeroCertidao(e.target.value)}
                    className="h-11 sm:h-10 text-sm font-mono"
                  />
                </div>

                {/* Data de Expedição */}
                <div className="space-y-1.5">
                  <Label className="text-xs sm:text-sm font-semibold flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-slate-600" />
                    Data de Expedição <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    type="text"
                    required
                    placeholder="DD/MM/AAAA"
                    value={dataExpedicao}
                    onChange={(e) => handleExpedicaoChange(e.target.value)}
                    className="h-11 sm:h-10 text-sm"
                  />
                </div>
              </div>

              {/* Box de Validade Legal de 90 Dias */}
              {dataExpedicao && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-emerald-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>
                      <strong>Validade Legal:</strong> Expedida em {dataExpedicao} • Válida até{' '}
                      <strong>{dataValidade}</strong>
                    </span>
                  </div>
                  <span className="font-bold text-xs bg-emerald-200/80 text-emerald-900 px-2.5 py-0.5 rounded-full w-fit">
                    {diasRestantes >= 0 ? `${diasRestantes} dias restantes` : 'Vencida'}
                  </span>
                </div>
              )}
            </CardContent>
          </Card>

          {/* 3. DADOS DE IDENTIFICAÇÃO E REDE */}
          <Card className="border-slate-200 shadow-xs bg-white overflow-hidden">
            <CardHeader className="bg-slate-50/70 border-b border-slate-100 py-3.5 px-4 sm:px-6">
              <CardTitle className="text-sm sm:text-base font-bold flex items-center gap-2 text-slate-800">
                <Network className="w-4 h-4 text-purple-600" />
                3. Informações de Contato e Rede
              </CardTitle>
              <CardDescription className="text-xs text-slate-500">
                Vincule o documento à sua rede ministerial para supervisão diaconal.
              </CardDescription>
            </CardHeader>

            <CardContent className="p-4 sm:p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* Rede Ministerial */}
                <div className="space-y-1.5 sm:col-span-1">
                  <Label className="text-xs sm:text-sm font-semibold">
                    Rede Ministerial <span className="text-destructive">*</span>
                  </Label>
                  <select
                    value={rede}
                    onChange={(e) => setRede(e.target.value as RedeType)}
                    className="w-full h-11 sm:h-10 px-3 py-2 bg-background border border-input rounded-lg text-xs sm:text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-ring cursor-pointer"
                  >
                    {REDES_DISPONIVEIS.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Telefone / WhatsApp */}
                <div className="space-y-1.5 sm:col-span-1">
                  <Label className="text-xs sm:text-sm font-semibold flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-slate-600" />
                    Celular / WhatsApp
                  </Label>
                  <Input
                    type="text"
                    placeholder="(00) 00000-0000"
                    value={telefone}
                    onChange={(e) => setTelefone(maskPhone(e.target.value))}
                    className="h-11 sm:h-10 text-sm"
                  />
                </div>

                {/* E-mail */}
                <div className="space-y-1.5 sm:col-span-1">
                  <Label className="text-xs sm:text-sm font-semibold flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-slate-600" />
                    E-mail de Contato
                  </Label>
                  <Input
                    type="email"
                    placeholder="seuemail@exemplo.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="h-11 sm:h-10 text-sm"
                  />
                </div>
              </div>

              {/* Termo de Consentimento LGPD */}
              <div className="pt-2">
                <label className="flex items-start gap-2.5 p-3 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-100/60 transition-colors">
                  <input
                    type="checkbox"
                    checked={lgpdConsent}
                    onChange={(e) => setLgpdConsent(e.target.checked)}
                    className="mt-0.5 rounded text-primary focus:ring-primary w-4 h-4 cursor-pointer"
                  />
                  <span className="text-xs text-slate-600 leading-relaxed">
                    Autorizo o tratamento e conferência dos dados desta Certidão de Antecedentes Criminais para fins exclusivos de supervisão institucional do ministério infantil, em conformidade com o <strong>Art. 7º, I da Lei 13.709/2018 (LGPD)</strong>.
                  </span>
                </label>
              </div>
            </CardContent>
          </Card>

          {/* Botão de Envio e Confirmação */}
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-end gap-3">
            {onGoHome && (
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={onGoHome}
                disabled={isSubmitting}
                className="w-full sm:w-auto text-xs sm:text-sm font-semibold h-11 sm:h-10 px-5 cursor-pointer"
              >
                Cancelar
              </Button>
            )}

            <Button
              type="submit"
              size="lg"
              disabled={isSubmitting || isScanning}
              className="w-full sm:w-auto font-bold gap-2 text-sm sm:text-base h-12 sm:h-11 px-8 cursor-pointer bg-blue-600 hover:bg-blue-700 text-white shadow-xs"
            >
              {isSubmitting ? (
                <span className="inline-flex items-center gap-2">
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                  Persistindo no Banco de Dados...
                </span>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  Confirmar e Salvar Certidão
                </>
              )}
            </Button>
          </div>
        </form>
      </main>

      {/* Footer */}
      <footer className="max-w-4xl w-full mx-auto py-4 text-center text-xs text-slate-400 border-t border-slate-200/60 mt-8">
        DocSafe LGPD • Tela Pública de Envio de Certidão /upload • Criptografia e Proteção de Dados
      </footer>

      {/* Modal da Câmera */}
      <CameraModal
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        onCapture={handleCameraCapture}
        title="Fotografar Certidão de Antecedentes"
      />
    </div>
  );
};
