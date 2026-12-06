import { useState } from 'react';
import { ShieldCheck, ArrowLeft, Cookie, Mail, Scale } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { getStoredCookieConsent, storeCookieConsent } from '../context/AuthContext';
import type { AppRoute } from '../types/academico';
import { formatExternalUrl } from '../utils/linkUtils';
import { useToast } from './ToastContainer';

interface PrivacyPageProps {
  onNavigate: (route: AppRoute) => void;
}

export function PrivacyPage({ onNavigate }: PrivacyPageProps) {
  const { t } = useI18n();
  const { showToast } = useToast();
  const initialConsent = getStoredCookieConsent();
  const [analytics, setAnalytics] = useState(initialConsent?.analytics !== false);
  const [advertising, setAdvertising] = useState(initialConsent?.advertising !== false);

  const handleSavePreferences = () => {
    storeCookieConsent({ essential: true, analytics, advertising });
    showToast(t.cookie.saved, 'success');
  };

  return (
    <main>
      <section className="bg-gradient-to-br from-[#0d3b4f] to-[#1a5f7a] text-white py-12 px-6 text-center">
        <div className="max-w-3xl mx-auto">
          <ShieldCheck className="w-12 h-12 mx-auto mb-3 text-[#61a5c2]" />
          <h1 className="text-3xl sm:text-4xl font-bold mb-2">Política de Privacidade</h1>
          <p className="text-sm sm:text-base text-sky-100">
            Em conformidade com a Lei Geral de Proteção de Dados (LGPD - Lei 13.709/2018) e o Marco
            Civil da Internet (Lei 12.965/2014)
          </p>
          <p className="text-xs text-sky-200/80 mt-3">Última atualização: 30 de maio de 2026 · Versão 2.0</p>
        </div>
      </section>

      <div className="max-w-4xl mx-auto px-4 sm:px-8 py-10 space-y-6">
        <button
          type="button"
          onClick={() => onNavigate({ page: 'home' })}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t.actions.backToLibrary}</span>
        </button>

        {/* Overview */}
        <section className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 shadow-sm border border-slate-200 dark:border-slate-800 space-y-4">
          <h2 className="text-xl font-bold text-[#1a5f7a] dark:text-[#61a5c2]">Visão Geral</h2>
          <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 leading-relaxed">
            A WZZM Acadêmico está comprometida com a proteção da sua privacidade e com a
            transparência no tratamento dos seus dados pessoais. Esta Política de Privacidade descreve
            como coletamos, usamos, armazenamos e protegemos suas informações, em conformidade com a{' '}
            <strong>Lei Geral de Proteção de Dados (LGPD - Lei 13.709/2018)</strong> e o{' '}
            <strong>Marco Civil da Internet (Lei 12.965/2014)</strong>.
          </p>
          <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-4 text-sm text-slate-700 dark:text-slate-300 space-y-1">
            <p className="font-bold text-[#1a5f7a] dark:text-[#61a5c2]">Encarregado de Proteção de Dados (DPO)</p>
            <p>Nome: Encarregado WZZM</p>
            <p>
              E-mail:{' '}
              <a href="mailto:wazzimagiygg@gmail.com" className="text-[#1a5f7a] dark:text-[#61a5c2] underline">
                wazzimagiygg@gmail.com
              </a>
            </p>
            <p>Assuntos: LGPD, privacidade, direitos do titular, solicitações de dados</p>
          </div>
        </section>

        {/* LGPD */}
        <section className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 shadow-sm border border-slate-200 dark:border-slate-800 space-y-5">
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
        <section className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 shadow-sm border border-slate-200 dark:border-slate-800 space-y-4">
          <h2 className="text-xl font-bold text-[#1a5f7a] dark:text-[#61a5c2] flex items-center gap-2">
            <Scale className="w-5 h-5" />
            <span>Marco Civil da Internet (Lei 12.965/2014)</span>
          </h2>
          <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            Seguimos os princípios de liberdade de expressão, proteção à privacidade, neutralidade de
            rede e guarda segura de registros de acesso por 6 meses (Art. 15), garantindo
            rastreabilidade e integridade da plataforma.
          </p>
        </section>

        {/* Interactive Cookie Controls */}
        <section className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 shadow-sm border border-slate-200 dark:border-slate-800 space-y-4">
          <h2 className="text-xl font-bold text-[#1a5f7a] dark:text-[#61a5c2] flex items-center gap-2">
            <Cookie className="w-5 h-5" />
            <span>Gerenciar Preferências de Cookies</span>
          </h2>
          <div className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
            <label className="flex items-center gap-2.5 opacity-75 cursor-not-allowed">
              <input type="checkbox" checked disabled className="accent-[#1a5f7a] w-4 h-4" />
              <span>{t.cookie.essential}</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={analytics}
                onChange={(e) => setAnalytics(e.target.checked)}
                className="accent-[#1a5f7a] w-4 h-4"
              />
              <span>{t.cookie.analytics}</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={advertising}
                onChange={(e) => setAdvertising(e.target.checked)}
                className="accent-[#1a5f7a] w-4 h-4"
              />
              <span>{t.cookie.advertising}</span>
            </label>
          </div>
          <button
            type="button"
            onClick={handleSavePreferences}
            className="px-5 py-2.5 rounded-full bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            Salvar preferências
          </button>
        </section>

        {/* Contact */}
        <section className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 shadow-sm border border-slate-200 dark:border-slate-800 space-y-2">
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
