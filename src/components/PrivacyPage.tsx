import { useState } from 'react';
import { ShieldCheck, ArrowLeft, Cookie, Mail, Scale, Download, Trash2 } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import {
  buildLgpdPersonalDataExport,
  getStoredCookieConsent,
  revokeLgpdConsentAndClearLocalHistory,
  storeCookieConsent,
  useAuth,
} from '../context/AuthContext';
import type { AppRoute } from '../types/academico';
import { downloadCitationFile } from '../utils/formatters';
import { formatExternalUrl } from '../utils/linkUtils';
import { useToast } from './ToastContainer';

interface PrivacyPageProps {
  onNavigate: (route: AppRoute) => void;
}

export function PrivacyPage({ onNavigate }: PrivacyPageProps) {
  const { user } = useAuth();
  const { t } = useI18n();
  const { showToast } = useToast();
  const initialConsent = getStoredCookieConsent();
  const [analytics, setAnalytics] = useState(initialConsent?.analytics === true);
  const [advertising, setAdvertising] = useState(initialConsent?.advertising === true);
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const [revoking, setRevoking] = useState(false);

  const handleSavePreferences = () => {
    storeCookieConsent({ essential: true, analytics, advertising });
    showToast(t.cookie.saved, 'success');
  };

  const handleExportLgpdData = () => {
    const json = buildLgpdPersonalDataExport(user);
    downloadCitationFile(json, 'meus-dados-lgpd-wazzimagiygg.json', 'text/plain');
    showToast('Cópia dos seus dados exportada como Arquivo de Texto (JSON · LGPD Art. 18, V).', 'success');
  };

  const handleRevokeAndClear = async () => {
    setRevoking(true);
    try {
      await revokeLgpdConsentAndClearLocalHistory();
      setAnalytics(false);
      setAdvertising(false);
      setConfirmRevoke(false);
      showToast(
        'Consentimento não essencial revogado e registros locais do navegador removidos (LGPD Art. 18, VI e IX).',
        'info',
      );
    } finally {
      setRevoking(false);
    }
  };

  return (
    <main>
      <section className="bg-gradient-to-br from-[#0d3b4f] to-[#1a5f7a] text-white py-8 sm:py-12 px-4 sm:px-6 text-center">
        <div className="max-w-3xl mx-auto">
          <ShieldCheck className="w-10 h-10 sm:w-12 sm:h-12 mx-auto mb-3 text-[#61a5c2]" />
          <h1 className="text-2xl sm:text-4xl font-bold mb-2">Política de Privacidade</h1>
          <p className="text-sm sm:text-base text-sky-100">
            Em conformidade com a Lei Geral de Proteção de Dados (LGPD - Lei 13.709/2018) e o Marco
            Civil da Internet (Lei 12.965/2014)
          </p>
          <p className="text-xs text-sky-200/80 mt-3">
            Última atualização: 09 de dezembro de 2026 · Versão WAD.08.B9.02
          </p>
        </div>
      </section>

      <div className="max-w-4xl mx-auto px-3 sm:px-8 py-6 sm:py-10 space-y-5 sm:space-y-6">
        <button
          type="button"
          onClick={() => onNavigate({ page: 'home' })}
          className="inline-flex items-center gap-2 px-4 min-h-[42px] rounded-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t.actions.backToLibrary}</span>
        </button>

        {/* Overview */}
        <section className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-8 shadow-sm border border-slate-200 dark:border-slate-800 space-y-4">
          <h2 className="text-lg sm:text-xl font-bold text-[#1a5f7a] dark:text-[#61a5c2]">Visão Geral</h2>
          <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 leading-relaxed">
            A WZZM Acadêmico está comprometida com a proteção da sua privacidade e com a
            transparência no tratamento dos seus dados pessoais. Esta Política de Privacidade descreve
            como coletamos, usamos, armazenamos e protegemos suas informações, em conformidade com a{' '}
            <strong>Lei Geral de Proteção de Dados (LGPD - Lei 13.709/2018)</strong> e o{' '}
            <strong>Marco Civil da Internet (Lei 12.965/2014)</strong>.
          </p>
          <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-4 text-sm text-slate-700 dark:text-slate-300 space-y-1 break-words">
            <p className="font-bold text-[#1a5f7a] dark:text-[#61a5c2]">Encarregado de Proteção de Dados (DPO)</p>
            <p>Responsável: Encarregado de Privacidade WZZM</p>
            <p>
              E-mails oficiais:{' '}
              <a href="mailto:wazzimagiygg@gmail.com" className="text-[#1a5f7a] dark:text-[#61a5c2] underline break-all">
                wazzimagiygg@gmail.com
              </a>{' '}
              ·{' '}
              <a
                href="mailto:pedrohenriquecardonaperes@gmail.com"
                className="text-[#1a5f7a] dark:text-[#61a5c2] underline break-all"
              >
                pedrohenriquecardonaperes@gmail.com
              </a>
            </p>
            <p>Assuntos: LGPD (Lei nº 13.709/2018), direitos do titular, portabilidade e eliminação de dados</p>
          </div>
        </section>

        {/* LGPD */}
        <section className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-8 shadow-sm border border-slate-200 dark:border-slate-800 space-y-5">
          <h2 className="text-xl font-bold text-[#1a5f7a] dark:text-[#61a5c2]">
            Lei Geral de Proteção de Dados (Lei 13.709/2018)
          </h2>

          <div>
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-200 mb-2">1. Quais dados coletamos?</h3>
            <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
              <li>
                <strong>Dados de identificação:</strong> Nome e e-mail (fornecidos via autenticação
                Google ou cadastro).
              </li>
              <li>
                <strong>UID (Identificador único):</strong> Para identificação segura do usuário.
              </li>
              <li>
                <strong>Conteúdo criado:</strong> Artigos, contribuições e metadados acadêmicos.
              </li>
              <li>
                <strong>Dados de navegação:</strong> Endereço de IP, user agent e páginas acessadas.
              </li>
              <li>
                <strong>Histórico de interações:</strong> Data de acesso e visualizações de artigos.
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-200 mb-2">
              2. Bases Legais para Tratamento (Art. 7º)
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse border border-slate-200 dark:border-slate-700">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800 text-left">
                    <th className="p-3 border border-slate-200 dark:border-slate-700 font-semibold text-slate-700 dark:text-slate-200">
                      Base Legal
                    </th>
                    <th className="p-3 border border-slate-200 dark:border-slate-700 font-semibold text-slate-700 dark:text-slate-200">
                      Aplicação
                    </th>
                  </tr>
                </thead>
                <tbody className="text-slate-700 dark:text-slate-300">
                  <tr>
                    <td className="p-3 border border-slate-200 dark:border-slate-700">Consentimento (Art. 7º, I)</td>
                    <td className="p-3 border border-slate-200 dark:border-slate-700">
                      Aceite dos termos e políticas de privacidade
                    </td>
                  </tr>
                  <tr>
                    <td className="p-3 border border-slate-200 dark:border-slate-700">Execução de contrato (Art. 7º, V)</td>
                    <td className="p-3 border border-slate-200 dark:border-slate-700">
                      Prestação dos serviços da plataforma
                    </td>
                  </tr>
                  <tr>
                    <td className="p-3 border border-slate-200 dark:border-slate-700">Interesse legítimo (Art. 7º, IX)</td>
                    <td className="p-3 border border-slate-200 dark:border-slate-700">
                      Melhorias de segurança, experiência e análises internas
                    </td>
                  </tr>
                  <tr>
                    <td className="p-3 border border-slate-200 dark:border-slate-700">
                      Cumprimento de obrigação legal (Art. 7º, II)
                    </td>
                    <td className="p-3 border border-slate-200 dark:border-slate-700">
                      Manutenção de registros conforme exigência legal
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-200 mb-2">
              3. Seus Direitos como Titular (Arts. 18-22)
            </h3>
            <ul className="list-disc pl-5 space-y-1 text-sm text-slate-700 dark:text-slate-300">
              <li>Confirmação de tratamento e acesso aos dados armazenados</li>
              <li>Correção de dados incompletos, inexatos ou desatualizados</li>
              <li>Portabilidade dos dados em formato estruturado</li>
              <li>Eliminação (direito ao esquecimento) em até 30 dias após solicitação</li>
              <li>Revogação de consentimento a qualquer momento</li>
            </ul>
          </div>
        </section>

        {/* Marco Civil */}
        <section className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-8 shadow-sm border border-slate-200 dark:border-slate-800 space-y-4">
          <h2 className="text-lg sm:text-xl font-bold text-[#1a5f7a] dark:text-[#61a5c2] flex items-center gap-2">
            <Scale className="w-5 h-5 shrink-0" />
            <span>Marco Civil da Internet (Lei 12.965/2014)</span>
          </h2>
          <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            Seguimos os princípios de liberdade de expressão, proteção à privacidade, neutralidade de
            rede e guarda segura de registros de acesso por 6 meses (Art. 15), garantindo
            rastreabilidade e integridade da plataforma.
          </p>
        </section>

        {/* Interactive Cookie Controls + LGPD Art. 18 Self-Service */}
        <section className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-8 shadow-sm border border-slate-200 dark:border-slate-800 space-y-5">
          <h2 className="text-lg sm:text-xl font-bold text-[#1a5f7a] dark:text-[#61a5c2] flex items-center gap-2">
            <Cookie className="w-5 h-5 shrink-0" />
            <span>Gerenciar Consentimento &amp; Direitos LGPD (Arts. 7º e 18)</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            Cookies não essenciais permanecem desativados por padrão (consentimento opt-in) até que
            você autorize expressamente abaixo.
          </p>
          <div className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
            <label className="flex items-center gap-2.5 min-h-[36px] opacity-75 cursor-not-allowed">
              <input type="checkbox" checked disabled className="accent-[#1a5f7a] w-4 h-4 shrink-0" />
              <span>{t.cookie.essential}</span>
            </label>
            <label className="flex items-center gap-2.5 min-h-[36px] cursor-pointer">
              <input
                type="checkbox"
                checked={analytics}
                onChange={(e) => setAnalytics(e.target.checked)}
                className="accent-[#1a5f7a] w-4 h-4 shrink-0"
              />
              <span>{t.cookie.analytics}</span>
            </label>
            <label className="flex items-center gap-2.5 min-h-[36px] cursor-pointer">
              <input
                type="checkbox"
                checked={advertising}
                onChange={(e) => setAdvertising(e.target.checked)}
                className="accent-[#1a5f7a] w-4 h-4 shrink-0"
              />
              <span>{t.cookie.advertising}</span>
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={handleSavePreferences}
              className="px-5 min-h-[42px] rounded-full bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              Salvar preferências
            </button>

            <button
              type="button"
              onClick={handleExportLgpdData}
              className="inline-flex items-center gap-2 px-5 min-h-[42px] rounded-full border border-[#1a5f7a] text-[#1a5f7a] dark:text-[#61a5c2] dark:border-[#61a5c2] hover:bg-sky-50 dark:hover:bg-slate-800 text-sm font-semibold transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Exportar Meus Dados (Arquivo Texto · JSON)</span>
            </button>

            {!confirmRevoke ? (
              <button
                type="button"
                onClick={() => setConfirmRevoke(true)}
                className="inline-flex items-center gap-2 px-5 min-h-[42px] rounded-full border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-sm font-semibold transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Revogar Consentimento &amp; Limpar Dados Locais</span>
              </button>
            ) : (
              <div className="inline-flex flex-wrap items-center gap-2 p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs">
                <span className="font-semibold text-rose-800 dark:text-rose-200">
                  Confirmar revogação e limpeza local?
                </span>
                <button
                  type="button"
                  disabled={revoking}
                  onClick={() => void handleRevokeAndClear()}
                  className="px-3 min-h-[38px] rounded-lg bg-rose-700 hover:bg-rose-800 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {revoking ? 'Limpando...' : 'Sim, revogar e limpar'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRevoke(false)}
                  className="px-3 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Crawler / Archive / AI Transparency */}
        <section className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-8 shadow-sm border border-slate-200 dark:border-slate-800 space-y-3">
          <h2 className="text-base sm:text-lg font-bold text-[#1a5f7a] dark:text-[#61a5c2]">
            Política de Proteção contra Arquivadores, Raspagem Wikimedia &amp; Robôs de IA (WAD.08)
          </h2>
          <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            Para proteger a integridade dos dados acadêmicos, autorais e registros de titulares no
            portal, aplicamos restrições ativas contra arquivamento automático pelo{' '}
            <strong>Wayback Machine / Internet Archive</strong>, contra raspagem automatizada pela{' '}
            <strong>Wikipédia / Wikimedia Foundation</strong> e contra coletores de chatbots
            externos, permitindo acesso exclusivamente a buscadores acadêmicos (Google Scholar) e às
            plataformas autorizadas <strong>Google Gemini</strong> e <strong>DeepSeek</strong>.
          </p>
        </section>

        {/* Contact */}
        <section className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-8 shadow-sm border border-slate-200 dark:border-slate-800 space-y-2 break-words">
          <h2 className="text-xl font-bold text-[#1a5f7a] dark:text-[#61a5c2] flex items-center gap-2">
            <Mail className="w-5 h-5" />
            <span>Canais de Atendimento</span>
          </h2>
          <p className="text-sm text-slate-700 dark:text-slate-300">
            <strong>E-mail do DPO:</strong>{' '}
            <a href="mailto:wazzimagiygg@gmail.com" className="text-[#1a5f7a] dark:text-[#61a5c2] underline">
              wazzimagiygg@gmail.com
            </a>
          </p>
          <p className="text-sm text-slate-700 dark:text-slate-300">
            <strong>Central de Suporte:</strong>{' '}
            <a
              href={formatExternalUrl('https://support.wazzimagiygg.com')}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#1a5f7a] dark:text-[#61a5c2] underline"
            >
              support.wazzimagiygg.com
            </a>
          </p>
        </section>
      </div>
    </main>
  );
}
