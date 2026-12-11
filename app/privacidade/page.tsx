import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Política de Privacidade — TestaPC",
  description:
    "Como o TestaPC trata dados: os testes rodam no seu navegador, e explicamos o uso de armazenamento local, Cloudflare e Google AdSense.",
};

/*
 * PREENCHA ANTES DE PUBLICAR: estes dados aparecem na página.
 * O AdSense exige que a política identifique quem responde pelo site e
 * ofereça um contato.
 */
const SITE = {
  nome: "TESTAPC",
  url: "https://testapc.com",
  responsavel: "Filipe Braga",
  email: "flipsbraga@gmail.com",
};

const ATUALIZADO_EM = "11 de dezembro de 2026";

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="space-y-3">
      <h2 id={id} className="text-lg font-semibold tracking-tight">
        {title}
      </h2>
      {children}
    </section>
  );
}

const ext = "text-primary underline underline-offset-2 hover:text-on-primary-container";

export default function Privacidade() {
  return (
    <article className="mx-auto max-w-3xl space-y-8 text-[15px] leading-relaxed text-on-surface-variant">
      <header className="space-y-2 border-b border-outline-variant pb-6">
        <p className="font-mono text-[11px] uppercase tracking-widest text-on-surface-muted">
          <span className="text-primary">Legal / </span>Privacidade
        </p>
        <h1 className="text-3xl font-medium tracking-tight text-on-surface">Política de Privacidade</h1>
        <p className="text-sm text-on-surface-muted">Última atualização: {ATUALIZADO_EM}</p>
      </header>

      <p>
        Esta política explica quais informações o <strong className="text-on-surface">{SITE.nome}</strong> ({SITE.url})
        trata quando você usa o site, de acordo com a Lei Geral de Proteção de Dados (LGPD, Lei nº 13.709/2018).
      </p>

      <Section id="resumo" title="Resumo">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Os testes de hardware rodam no seu navegador. Imagem da câmera, áudio do microfone e resultados dos testes não são enviados aos nossos servidores.</li>
          <li>Não exigimos cadastro, login nem pedimos nome ou e-mail para usar os testes.</li>
          <li>Algumas preferências ficam salvas apenas no seu dispositivo (por exemplo, o tema claro ou escuro).</li>
          <li>O site pode exibir anúncios do Google AdSense, que usa cookies. Os detalhes estão na seção “Publicidade”.</li>
        </ul>
      </Section>

      <Section id="controlador" title="Quem é o responsável">
        <p>
          O responsável pelo site é <strong className="text-on-surface">{SITE.responsavel}</strong>. Para qualquer
          dúvida ou solicitação sobre dados pessoais, escreva para{" "}
          <a className={ext} href={`mailto:${SITE.email}`}>
            {SITE.email}
          </a>
          .
        </p>
      </Section>

      <Section id="testes" title="O que os testes acessam no seu dispositivo">
        <p>
          Cada teste só lê o que é necessário para funcionar, e tudo é processado localmente no navegador:
        </p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong className="text-on-surface">Câmera e microfone:</strong> só são acessados depois que você autoriza
            no navegador. A imagem e o áudio são exibidos na tela para o teste e não são gravados nem enviados.
          </li>
          <li>
            <strong className="text-on-surface">Teclado, mouse e controles:</strong> os eventos de entrada são
            usados apenas para mostrar o resultado do teste.
          </li>
          <li>
            <strong className="text-on-surface">Informações do equipamento:</strong> número de núcleos, plataforma,
            resolução da tela, informações da placa de vídeo (WebGL), memória e bateria, quando o navegador as
            disponibiliza. Elas são mostradas na tela e não são coletadas por nós.
          </li>
        </ul>
        <p>Você pode revogar as permissões de câmera e microfone a qualquer momento nas configurações do navegador.</p>
      </Section>

      <Section id="armazenamento" title="Dados salvos no seu navegador">
        <p>
          Usamos o armazenamento local do navegador (localStorage e sessionStorage), que fica apenas no seu dispositivo
          e não é enviado a nós:
        </p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Preferência de tema (claro ou escuro).</li>
          <li>Progresso do teste de teclado durante a sessão da aba.</li>
          <li>
            Dados que você digita no <strong className="text-on-surface">Laudo Técnico</strong> (como número da OS, nome
            do cliente, modelo, número de série, técnico e observações), para não perder o preenchimento ao recarregar.
            Eles permanecem no seu dispositivo e não são enviados.
          </li>
        </ul>
        <p>Para apagar esses dados, limpe os dados do site nas configurações do navegador.</p>
      </Section>

      <Section id="rede" title="Teste de rede e Cloudflare">
        <p>
          A página de teste de rede faz requisições ao serviço público de medição de velocidade da Cloudflare
          (speed.cloudflare.com), tanto ao ser aberta, para identificar seu provedor e a cidade aproximada da conexão,
          quanto ao executar as medições de download, upload e latência. Nessas requisições, a Cloudflare recebe dados
          técnicos da conexão, como o endereço IP, e os trata conforme a{" "}
          <a className={ext} href="https://www.cloudflare.com/privacypolicy/" target="_blank" rel="noopener noreferrer">
            política de privacidade da Cloudflare
          </a>
          . Nós não armazenamos esses dados.
        </p>
      </Section>

      <Section id="hospedagem" title="Hospedagem e registros de acesso">
        <p>
          O site é servido por um provedor de hospedagem (atualmente o GitHub Pages). Como em qualquer servidor web, o
          provedor pode registrar dados técnicos do acesso, como endereço IP, data e hora e navegador, para segurança e
          funcionamento do serviço, conforme a política de privacidade dele.
        </p>
      </Section>

      <Section id="publicidade" title="Publicidade e Google AdSense">
        <p>
          Este site utiliza ou poderá utilizar o Google AdSense para exibir anúncios. Quando os anúncios estão ativos,
          fornecedores terceiros, incluindo o Google, usam cookies para veicular anúncios com base em visitas anteriores
          do usuário a este e a outros sites.
        </p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            O uso de cookies de publicidade pelo Google permite que ele e seus parceiros exibam anúncios com base na sua
            visita a este site e/ou a outros sites na internet.
          </li>
          <li>
            Fornecedores terceiros também podem colocar e ler cookies no seu navegador, ou usar web beacons e endereços
            IP, para coletar informações como resultado da veiculação de anúncios.
          </li>
          <li>
            Você pode desativar a publicidade personalizada nas{" "}
            <a className={ext} href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">
              Configurações de anúncios do Google
            </a>
            . Também é possível recusar o uso de cookies de alguns fornecedores terceiros em{" "}
            <a className={ext} href="https://www.aboutads.info" target="_blank" rel="noopener noreferrer">
              aboutads.info
            </a>
            .
          </li>
          <li>
            Saiba como o Google usa dados quando você usa sites de parceiros em{" "}
            <a
              className={ext}
              href="https://policies.google.com/technologies/partner-sites"
              target="_blank"
              rel="noopener noreferrer"
            >
              policies.google.com/technologies/partner-sites
            </a>
            .
          </li>
          <li>
            Para visitantes do Espaço Econômico Europeu e do Reino Unido, exibimos uma mensagem de consentimento antes
            de usar cookies para anúncios, quando a lei exige.
          </li>
        </ul>
      </Section>

      <Section id="cookies" title="Cookies">
        <p>
          O {SITE.nome} não define cookies próprios para identificar você. Cookies só são gravados por terceiros, como
          os de publicidade descritos acima, quando os anúncios estão ativos. Você pode bloquear ou apagar cookies nas
          configurações do seu navegador; isso não impede o uso dos testes.
        </p>
      </Section>

      <Section id="direitos" title="Seus direitos (LGPD)">
        <p>
          Nos termos do art. 18 da LGPD, você pode solicitar a confirmação de tratamento, o acesso, a correção, a
          anonimização ou eliminação de dados, a portabilidade, informações sobre compartilhamento e a revogação de
          consentimento. Como não mantemos cadastro de usuários, a maior parte dos dados fica apenas no seu dispositivo e
          você mesmo pode apagá-la. Para solicitações sobre dados tratados por nós, use o e-mail{" "}
          <a className={ext} href={`mailto:${SITE.email}`}>
            {SITE.email}
          </a>
          .
        </p>
      </Section>

      <Section id="criancas" title="Crianças">
        <p>O site é uma ferramenta técnica geral e não é direcionado a menores de 13 anos.</p>
      </Section>

      <Section id="alteracoes" title="Alterações nesta política">
        <p>
          Podemos atualizar esta política para refletir mudanças no site ou na lei. A data no topo da página indica a
          versão mais recente.
        </p>
      </Section>

      <p className="border-t border-outline-variant pt-6 text-sm">
        <Link href="/" className={ext}>
          Voltar ao início
        </Link>
      </p>
    </article>
  );
}
