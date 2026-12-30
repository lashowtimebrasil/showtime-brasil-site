# Site do Showtime Brasil

A casa da Lakernation no Brasil, agora com endereço próprio. Este guia é para o Pedro: o que o site faz, como usar no dia a dia e o passo a passo para colocá-lo no ar. Custo mensal: zero. O único gasto é o domínio `showtimebrasil.com` (comprado na HostGator; veja a renovação no passo 3).

## Como funciona, em quatro linhas

1. **Astro** gera o site inteiro como páginas HTML prontas: rápidas, boas para o Google e para o AdSense.
2. **GitHub** guarda os arquivos. Uma **GitHub Action** roda de hora em hora, baixa agenda, resultados, classificação e números de cada jogo (dados públicos da ESPN) e atualiza o site sozinha.
3. **Cloudflare Pages** publica de graça a cada atualização.
4. O **placar ao vivo** e a **barra rolante** buscam os dados direto no navegador de quem visita, sem servidor. Testamos: a ESPN permite (CORS aberto) e o `cdn.nba.com` bloqueia (dá 403 fora do site da NBA). Por isso não precisa de Cloudflare Worker.

## O que tem no site

| Página | Endereço | O que faz |
| --- | --- | --- |
| Início | `/` | Placar ou próximo jogo, últimas notícias, resultados, próximos jogos e classificação |
| Barra rolante | todas as páginas | Placares da rodada da NBA e manchetes. Atualiza sozinha a cada 60 s (20 s com jogo rolando) |
| Ao vivo | `/ao-vivo/` | Placar, quarto a quarto, comparação de estatísticas e destaques, a cada 15 s |
| OBS | `/obs/?modo=barra` | Faixa de placar com fundo transparente para usar em live ou vídeo gravado |
| Jogos | `/jogos/` | Agenda da temporada em horário de Brasília, onde assistir, resultados e classificação dos dois lados |
| Onde assistir | `/onde-assistir/` | Horário e canal dos próximos jogos. Página fixa para quem procura isso no Google; atualiza sozinha |
| Classificação | `/classificacao/` | Tabela completa do Oeste e do Leste, atualizada sozinha |
| Dia de jogo | `/jogos/<id>/` | Horário, TV, campanhas, confrontos e a arte dos próximos 8 jogos. Depois da partida, o mesmo endereço vira o pós-jogo |
| Artes dos jogos | `/arte/pre-<id>.jpg` e `/arte/pos-<id>.jpg` | JPG 1080×1350, com botão de baixar na página do jogo. É o que o robô posta |
| Pós-jogo em números | `/jogos/<id>/` | Página automática de cada jogo encerrado |
| Card do pós-jogo | `/card/<id>/` | Arte 1080×1350 do pós-jogo, pronta para print e Instagram |
| Notícias | `/noticias/` | Matérias completas, com botão de postar no X |
| Link curto | `/n/<número>/` | Leva à matéria. É o link que vai no post do X |
| Almanaque | `/almanaque/` | Página do podcast de história. **Escondida até a estreia** (veja abaixo) |
| Episódios | `/episodios/` | Giro, Almanaque e podcast, cada um com transcrição. Também escondida até o primeiro episódio |
| Sobre | `/sobre/` | Quem somos e mídia kit |
| Links | `/links/` | Página para a bio das redes, com a portinha do LA Brazucas |
| Privacidade | `/privacidade/` | Exigida pelo AdSense |

E, para o Google: `sitemap-index.xml`, `sitemap-noticias.xml` (só as matérias dos últimos 2 dias), `robots.txt`, `rss.xml`, dados estruturados (NewsArticle, SportsEvent, PodcastEpisode) e meta tags de compartilhamento em todas as páginas.

## Rodar no seu computador

O Node.js já está instalado nesta máquina. Na primeira vez, dentro da pasta `site`:

```powershell
npm install
```

Para abrir o site em http://localhost:4321:

```powershell
npm run dev
```

O `npm run dev` baixa placar, agenda e tabela atualizados antes de abrir. Sem internet, abre com os últimos dados que tiver.

No modo `npm run dev` você vê coisas que o público não vê: matérias em rascunho (selo laranja), caixas tracejadas onde entram os anúncios e, em cada matéria, o **post pronto para o X**.

## Placar e tabela: você não atualiza nada

| O quê | Como se atualiza | De quanto em quanto tempo |
| --- | --- | --- |
| Placar no painel ao vivo e no OBS | O navegador de quem está vendo busca direto na ESPN | A cada 15 s durante o jogo |
| Barra rolante com os placares da rodada | Direto da ESPN, no navegador | A cada 20 s com jogo rolando, 60 s sem jogo |
| Classificação, agenda, resultados e pós-jogo | A GitHub Action baixa os dados e republica o site | De hora em hora, 24 horas por dia |

A tabela e a agenda mostram a hora da última atualização ("Atualizada sozinha · 20/12 às 19h58"). Se um dia essa hora parar de andar, a Action parou: veja o passo 4 do "Passo a passo".

Antes de o site estar no ar, a Action ainda não roda. No seu computador, os dados se atualizam toda vez que você abre o `npm run dev`, ou na hora com:

```powershell
npm run dados
```

## Dia a dia

### Publicar uma notícia

1. Crie o arquivo, dizendo de quem é a foto (de quem jogou o jogo ou de quem é o assunto):

   ```powershell
   npm run nova-noticia -- "Lakers vencem o Pacers e chegam a cinco vitórias seguidas" --foto "Austin Reaves"
   ```

2. Abra o arquivo criado em `src/content/noticias/` e preencha:
   - `legendaFoto`: quem está na foto e, se for foto de arquivo, diga isso (ex.: "LeBron James nos tempos de Lakers (foto de arquivo)").
   - `linhaFina`: o resumo que aparece embaixo do título e no Google.
   - o texto da matéria, embaixo da segunda linha `---`. Use `##` para intertítulos e `**negrito**`.
3. Confira em `npm run dev`. Quando estiver bom, troque `rascunho: true` para `rascunho: false`.
4. Envie para o GitHub (veja "Enviar mudanças"). Em um ou dois minutos está no ar.
5. Na página da matéria, no seu computador, clique em **Abrir o post no X**: o X abre com o texto e o link curto prontos. É de graça, sem API.

As primeiras nove matérias (seis notícias, duas análises e um artigo) já estão publicadas, com dados conferidos em 21/12 e foto. Próximo número livre: 10 (o `npm run nova-noticia` calcula sozinho).

### Notícia, análise ou artigo

O site tem três seções, e cada card mostra o tipo na etiqueta amarela:

| Tipo | O que é | Pasta | Exemplo que já está lá |
| --- | --- | --- | --- |
| **Notícia** | O fato: resultado, lesão, troca, agenda | `src/content/noticias/` | "Reaves faz 35 pontos duas noites seguidas" |
| **Análise** | O que os números e a tabela dizem | `src/content/analises/` | "Lakers estão a um jogo do topo do Oeste" |
| **Artigo** | Texto de fundo, com argumento ou história; sem dia fixo | `src/content/artigos/` | "36,4 pontos por jogo: a temporada do Luka" |

Os três têm a mesma ficha (foto obrigatória, fontes, post do X, link curto). Para criar, é o mesmo comando, com `--analise` ou `--artigo` no fim:

```powershell
npm run nova-noticia -- "Por que o Lakers defende melhor sem o Luka" --foto "Austin Reaves" --artigo
```

Para mudar o tipo de uma matéria, mova o arquivo `.md` de uma pasta para a outra. O número do link curto (`/n/7/`) é um só para os três tipos; o comando já escolhe o próximo livre. Na home, as notícias vêm primeiro; análises e artigos aparecem em blocos próprios logo abaixo.

### Vitrine do YouTube e do Spotify

A home tem o bloco "Assista e ouça":

- **YouTube:** os 3 últimos vídeos do canal aparecem sozinhos (a Action confere de hora em hora, pelo feed público do YouTube, sem chave nem custo). O vídeo só carrega quando a pessoa clica, no modo de privacidade do YouTube. Basta o link do canal em `src/config.ts` estar certo; se a descoberta automática falhar, cole o código `UC...` do canal em `youtubeCanalId`.
- **Spotify:** cole o link do programa (`https://open.spotify.com/show/...`) em `redes.spotify` e o player com os últimos episódios aparece ao lado.

Enquanto o canal não tiver vídeos e o Spotify não tiver link, o bloco mostra o botão "Inscreva-se no canal" e o aviso de que o podcast vem aí.

**Radar de notícias com o Claude:** a tarefa agendada do Claude pode criar o rascunho direto em `src/content/noticias/` no mesmo formato, sempre com `rascunho: true` e com a foto de quem está na notícia. Você só revisa, troca para `false` e envia.

### Fotos: toda matéria tem foto, com crédito

- **A foto é obrigatória.** Matéria sem foto, ou com foto que não esteja no banco, não passa na publicação: o site acusa o erro e não vai ao ar.
- **A foto é de quem está na notícia.** Vitória do Lakers: alguém que jogou aquele jogo (o cestinha, por exemplo). Notícia sobre o Luka: foto do Luka.
- **Nunca repetir foto (regra de 21/12).** Cada matéria tem uma imagem diferente, para o leitor não achar que é a mesma notícia. Se o Luka já tem uma matéria com a foto dele, a próxima usa outra foto do Luka. No seu computador (`npm run dev`) aparece um aviso dourado embaixo da foto quando ela já está em outra matéria. A ordem de preferência:
  1. **O que veio com a notícia:** o print do vídeo ou a imagem do post que trouxe o assunto, com o crédito de quem publicou.
  2. **Logo, quando o assunto é uma empresa:** canal de TV, patrocinador, liga.
  3. **Foto livre nova** do Wikimedia, de jogador, ginásio ou torcida.
- **Segunda foto do mesmo jogador:** `npm run foto -- "Luka Doncic" --arquivo "File:Nome do arquivo.jpg" --chave luka-doncic-3` (a `--chave` guarda a foto nova sem apagar as outras).
- **Ginásio, torcida ou outro lugar do Wikimedia:** `npm run foto -- --chave ball-arena --nome "Ball Arena, em Denver" --arquivo "File:Nome do arquivo.jpg"`.
- **Print de vídeo ou imagem de post:** `npm run foto -- --externa --chave reaves-entrevista --nome "Austin Reaves em entrevista" --url "link da imagem" --credito "Reprodução / quem publicou" --fonte "link do post"`. Com um arquivo do seu computador, troque `--url` por `--local "C:\caminho\imagem.jpg"`. A legenda mostra "Imagem: Reprodução / ...".
- **Logo:** igual ao print, com `--logo` (monta um cartão branco com a logo no meio, inteira em qualquer recorte). Exemplo: a da Spectrum SportsNet.
- **Foto de terceiro sempre com a fonte (decisão do Pedro, 23/12):** no Telegram, escreva `fonte: ESPN` (ou o link) na legenda da foto. O crédito sai "Reprodução / ESPN". Esqueceu? Mande `fonte: ESPN` logo depois da foto; se a matéria já estiver pronta para aprovar, toque em **Ajustar** e mande a mesma coisa.
- **O jeito mais fácil:** me mande o link ou o print aqui na conversa, que eu baixo, recorto e coloco.
- **Só fotos livres.** O `npm run foto -- "Nome do jogador"` busca no Wikimedia Commons uma foto com licença livre (Creative Commons ou domínio público), dando preferência às fotos com a camisa do Lakers. Ele baixa, deixa leve para o site e anota autor e licença em `src/data/fotos.json`. O crédito aparece embaixo da foto, como a licença exige.
- **Outra foto do mesmo jogador:** o comando mostra as outras opções. Para trocar: `npm run foto -- "Luka Doncic" --arquivo "File:Nome do arquivo.jpg"`.
- **Foto de arquivo:** fotos livres quase nunca são do jogo da véspera. Nesses casos, diga "foto de arquivo" na legenda.
- **Foto sua ou de parceiro:** coloque o arquivo em `public/fotos/`, acrescente uma entrada em `src/data/fotos.json` com o mesmo formato (com `credito` e `licenca`) e rode `npm run foto -- --otimizar-todas` para deixá-la leve.
- **Sem foto livre:** o comando avisa e não inventa nada. Evite foto do Google Imagens e de agências (Getty, AP, Reuters), que são protegidas. Print de post ou vídeo é decisão sua (o risco jurídico é seu, como combinado); sempre com o crédito de quem publicou.
- **Enquadramento:** se o rosto ficar cortado no recorte, acrescente `"foco": "50% 15%"` na foto em `src/data/fotos.json` (o segundo número sobe ou desce o recorte).

Já estão no banco: Austin Reaves, LeBron James (com a camisa do Lakers) e Luka Dončić (com a camisa do Lakers, janeiro de 2026).

### Almanaque e episódios: escondidos até a estreia

Enquanto não houver nenhum episódio com `rascunho: false`, o Almanaque e os Episódios não aparecem no menu, na home, no Sobre, no sitemap nem no Google. No dia em que você publicar o primeiro episódio, tudo isso aparece sozinho, inclusive o banner do Almanaque na home.

### Publicar um episódio

Copie `src/content/episodios/almanaque-01-showtime-ano-zero.md`, troque os dados no topo (número, data, `spotifyEmbed` ou `youtubeId`, duração) e cole a transcrição no corpo. A transcrição é o que faz o episódio aparecer no Google. `programa` pode ser `almanaque`, `giro` ou `podcast`.

### Onde assistir no Brasil

Os canais do Brasil estão em `src/data/tv-brasil.json`, jogo a jogo, até o fim da temporada regular. A fonte é a [agenda da NBA com a região Brasil](https://www.nba.com/schedule/lakers?region=11), lida em 23/12/2026; lá, jogo sem canal passa só no NBA League Pass. O servidor da NBA recusa robôs, por isso a leitura não é automática: peça ao Claude "atualiza a TV dos jogos" de vez em quando, e quando saírem o play-in e os playoffs. Para mudar um jogo na mão, edite a linha com o número dele (está no endereço `/jogos/<id>/`).

### Trocar links, @ e textos fixos

Tudo fica em `src/config.ts`: endereço do site, @ das redes, links dos grupos do WhatsApp (`whatsappGrupo` para o Showtime e `laBrazucasWhatsapp` para a portinha do LA Brazucas), e-mail de contato, AdSense e Search Console. Campo vazio faz o item sumir do site. Canal do WhatsApp não entra: só os grupos.

### Mídia kit

Os números ficam em `src/data/midia-kit.json`. Deixe `null` o que ainda não tiver: a linha não aparece no site publicado.

### OBS

Em **Fontes → + → Navegador**, use o endereço do site com:

- `https://www.showtimebrasil.com/obs/?modo=barra`: faixa de placar (largura 1100, altura 90).
- `https://www.showtimebrasil.com/obs/?modo=completo`: painel inteiro (largura 1280, altura 900).
- Acrescente `&fundo=escuro` para fundo roxo, `&escala=1.5` para aumentar e `&jogo=<id>` para fixar um jogo (bom para testar com um jogo que já acabou).

Antes de o site estar no ar, funciona com `http://localhost:4321/obs/?modo=barra` e o `npm run dev` aberto.

## Passo a passo para colocar no ar

Meta: primeira versão no ar entre 28 e 30/12. Faça na ordem. Cada passo leva de 5 a 15 minutos.

### 1. GitHub (onde os arquivos ficam)

1. Entre ou crie uma conta em https://github.com. Pode ser a sua pessoal ou uma conta nova só do Showtime.
2. Instale o **GitHub Desktop** (https://desktop.github.com), que faz tudo com botões. O Git não está instalado nesta máquina e o GitHub Desktop resolve isso.
3. No GitHub Desktop: **File → Add local repository →** escolha a pasta `D:\D\Showtime Brasil\site` → ele vai oferecer **create a repository**. Aceite.
4. Clique em **Publish repository**, desmarque **Keep this code private** (repositório público = Actions de graça, sem limite) e publique com o nome `showtime-brasil-site`.
5. No site do GitHub, no repositório: **Settings → Actions → General → Workflow permissions →** marque **Read and write permissions** e salve. Isso deixa a Action gravar os dados novos.

Só a pasta `site` vai para o GitHub. Áudios, vídeos e o resto da pasta do Showtime ficam no seu computador.

**Enviar mudanças depois:** no GitHub Desktop, escreva um resumo no canto inferior esquerdo, clique em **Commit to main** e depois em **Push origin**.

### 2. Hospedagem: Cloudflare Pages (escolhida em 20/12/2026)

É grátis, faz os links curtos com redirecionamento de verdade e mostra estatísticas de visita sem aviso de cookie. O site já vem com as regras do Cloudflare prontas (`public/_headers` para cache e `_redirects` para os links curtos).

Em dezembro de 2026 o painel do Cloudflare (em português) leva para o **Workers**, que substitui o antigo Pages. O site já vem preparado para isso no arquivo `wrangler.jsonc`.

1. Crie uma conta em https://dash.cloudflare.com (plano grátis; não precisa de cartão).
2. **Computação → Workers e Pages → Criar aplicativo → Importar um repositório →** conecte o GitHub e escolha `showtime-brasil-site`.
3. Configure:
   - Nome do projeto: `showtime-brasil-site` (tem que ser igual ao `name` do `wrangler.jsonc`)
   - Comando da build: `npm run build`
   - Comando de implantação: `npx wrangler deploy`
   - O endereço `https://www.showtimebrasil.com` e a versão do Node já vêm no projeto; não precisa de variável.
4. **Implantar.** Em uns 2 minutos o site abre num endereço `showtime-brasil-site.<sua-conta>.workers.dev`. Confira a home, uma matéria e o `/ao-vivo/`.
5. Estatística de visitas sem cookie: **Web Analytics** (no menu, em Observability ou pela busca) → adicione o site `www.showtimebrasil.com` depois que o domínio estiver ligado. Esses números alimentam o mídia kit.

O plano grátis do Cloudflare permite 3.000 minutos de build por mês (cada publicação leva 1 a 2 minutos). A Action só grava (e publica) quando muda algo importante, o que dá por volta de 150 a 250 por mês. Você não precisa fazer nada para publicar: cada envio pelo GitHub Desktop e cada atualização de dados da Action vão ao ar sozinhos.

### 3. Domínio

**`showtimebrasil.com`, comprado na HostGator em 21/12/2026.** O endereço oficial do site é `https://www.showtimebrasil.com`; quem digitar sem o `www` cai no mesmo lugar.

Não precisa contratar hospedagem na HostGator: o domínio só vai "apontar" para o Cloudflare, onde o site fica de graça.

1. No Cloudflare: **Add a domain →** `showtimebrasil.com` → plano **Free**. Ele mostra dois servidores (nameservers), algo como `xxx.ns.cloudflare.com`.
2. Na HostGator: entre no Portal do Cliente, abra o domínio `showtimebrasil.com`, procure **Alterar servidores DNS (nameservers)** e troque os da HostGator pelos dois do Cloudflare. A troca leva de minutos a algumas horas; o Cloudflare manda um e-mail quando o domínio estiver ativo.
3. Com o domínio ativo: **Workers e Pages → showtime-brasil-site → Domínios → Adicionar domínio →** `www.showtimebrasil.com` e depois `showtimebrasil.com`. Se ele reclamar que já existe um registro, apague em **DNS → Registros** os registros `A`/`CNAME` de `www` e `showtimebrasil.com` que vieram da HostGator. O cadeado (HTTPS) vem de graça.
4. Para quem digitar sem `www` ir para o endereço oficial: no Cloudflare, abra o domínio, **Rules → Redirect Rules → Create rule →** modelo **Redirect from root to WWW** e salve.

**E-mail de contato grátis (`contato@showtimebrasil.com`):** com o domínio ativo no Cloudflare, abra **Compute → Email Service → Email Routing**, cadastre o seu Gmail em **Destination Addresses** (clique no link de confirmação que chega nele), apague em **DNS → Registros** o MX antigo que veio da HostGator, ligue o Email Routing e crie a regra `contato` → seu Gmail. Só recebe; responder sai pelo Gmail normal. Pronto: o que chegar em `contato@showtimebrasil.com` cai no seu Gmail. Esse endereço já aparece na página de privacidade e no mídia kit, e o AdSense gosta de ver um contato.

**Renovação:** a HostGator cobra uns R$ 95 por ano na renovação (preço público de dezembro de 2026). Para pagar menos, dá para transferir o domínio para o Cloudflare Registrar depois de 60 dias da compra: lá a renovação sai a preço de custo, cerca de US$ 10,50 por ano. É opcional; anote para olhar antes de dezembro de 2027.

*Se um dia quiser trocar para o GitHub Pages:* no repositório, **Settings → Pages → Source: GitHub Actions** e, em **Settings → Secrets and variables → Actions → Variables**, crie `HOSPEDAGEM` = `github` e `SITE_URL` com o endereço. A Action já sabe publicar lá.

### 4. Primeira rodada da automação

No GitHub: aba **Actions → Dados e publicação → Run workflow**. Deve terminar verde em menos de um minuto. Depois disso ela roda sozinha de hora em hora.

O GitHub desliga Actions agendadas de repositórios sem nenhuma atividade por 60 dias. Os próprios commits de dados contam como atividade, mas, se um dia a aba Actions mostrar o aviso, é só clicar em **Enable workflow**.

### Trocar o título depois de publicar

No Telegram, mande ao robô `/titulo`, o link da matéria e o título novo, na mesma mensagem. Ele mostra o antes e o depois e só troca quando você confirma. Para mudar o subtítulo ou o texto, edite o arquivo da matéria no site do GitHub (`src/content/` → pasta → arquivo → lápis → **Commit changes**).

### Fotos e o Google Discover

O Discover não tem cadastro: o Google escolhe. Ele recomenda foto na horizontal (16:9) com 1.200 px de largura ou mais. O site cuida disso sozinho: cada matéria ganha uma versão 1200x675 em `/og/<número>.jpg` (`src/lib/foto-google.ts`), usada no Google e na prévia do link. O post do X continua com a foto inteira. Foto que não rende um recorte de pelo menos 960 px de largura fica como está, porque esticada sairia borrada: nesse caso, só uma foto maior resolve.

### 5. Google Search Console

1. Entre em https://search.google.com/search-console e adicione a propriedade do tipo **Domínio**: `showtimebrasil.com`.
2. O Google mostra um registro TXT. Como o domínio está no Cloudflare, ele costuma oferecer um botão para verificar direto pelo Cloudflare; se não oferecer, cole o TXT em **DNS → Records → Add record** no Cloudflare.
3. Em **Sitemaps**, envie `https://www.showtimebrasil.com/sitemap-index.xml` e depois `https://www.showtimebrasil.com/sitemap-noticias.xml`.
4. Em **Inspeção de URL**, cole o endereço da home e clique em **Solicitar indexação**. Repita com `/onde-assistir/` e `/classificacao/`.
5. Não apague o registro TXT do Cloudflare depois: é ele que mantém a verificação.

(Se preferir a verificação por **Tag HTML**, cole a meta tag inteira em `googleVerificacao`, em `src/config.ts`.)

### 6. Colar os códigos: AdSense, YouTube e Spotify

Todos ficam em `src/config.ts`, e o site aceita o código do jeito que o serviço entrega: não precisa limpar nada. Os campos novos usam crases (`` ` ``): cole **entre as crases**, mesmo que o código tenha várias linhas.

**Duas formas de mexer no `config.ts` com o site no ar:**

- **Pelo navegador (mais fácil):** no GitHub, abra o repositório → `src/config.ts` → ícone de lápis → cole → **Commit changes**. Em uns 2 minutos o Cloudflare publica.
- **Me mande o código aqui na conversa**, que eu coloco no arquivo e você envia pelo GitHub Desktop.

Antes de mexer pelo GitHub Desktop, clique em **Fetch origin / Pull origin**: a Action grava dados novos toda hora, e a sua cópia precisa estar em dia.

**Google Analytics**

1. Em https://analytics.google.com, crie a propriedade do site (fuso de Brasília, moeda real) e um fluxo de dados **Web** com `https://www.showtimebrasil.com`.
2. Copie o **ID da métrica**, que começa com `G-`, e cole em `analytics`, em `src/config.ts`. Esse código é público: pode mandar na conversa.
3. O site passa a mostrar o aviso de cookies. O Analytics só liga para quem clica em **Aceitar**, então ele mostra menos visitas do que o Cloudflare Web Analytics, que não usa cookies e conta todo mundo.
4. Quem quiser mudar de ideia usa o link **Cookies**, no rodapé.

**AdSense**

1. Em https://adsense.google.com, adicione o site `showtimebrasil.com`.
2. O AdSense mostra o **código do AdSense** (um `<script ...ca-pub-...>`) e às vezes a opção de **meta tag** ou **ads.txt**. Cole o script inteiro em `adsense.cliente`. Só isso: o site coloca sozinho o script em todas as páginas, a meta tag `google-adsense-account` e o arquivo `/ads.txt` com o seu código. Qualquer um dos três métodos de verificação que o AdSense pedir vai passar.
3. Espere uns 2 minutos depois do commit e clique em **Verificar** no AdSense. Depois, **Solicitar análise**.
4. A aprovação leva de dias a algumas semanas. Com poucas matérias o Google pode recusar por "conteúdo de baixo valor"; se isso acontecer, publique mais e peça de novo (não há penalidade).
5. Aprovado: ligue os **Anúncios automáticos** no painel do AdSense (só o código do passo 2 já basta). Se quiser controlar as posições, crie blocos em **Anúncios → Por bloco de anúncios** e cole o código de cada um em `adsense.slots` (topo, meio da página, dentro da matéria, lateral, rodapé).

**YouTube**

- O link do canal fica em `redes.youtube` (`https://www.youtube.com/@Showtime_Brasil`). O código do canal (`UCyQXb220abh1MZ09AT_gbMg`) já está em `youtubeCanalId`.
- A Action descobre o canal sozinha por esse link e, de hora em hora, põe os 3 últimos vídeos na home, com a miniatura de cada um. Enquanto o canal não tiver vídeo, ficam as capas do Giro Lakers, Shorts e Pós-jogo.

**Spotify**

- No Spotify for Creators (ou no app), abra o programa → **Compartilhar → Copiar link** (ou **Incorporar** e copie o código). Cole em `redes.spotify`.
- A home passa a mostrar o player com os últimos episódios, e o rodapé e a página `/links` ganham o botão do Spotify.

## Post automático nas redes

Quando o Pedro toca em Publicar no Telegram e a matéria entra no ar, o robô (`worker/x.js`) cuida das redes. O texto é sempre o **título**: notícia sai só com o título; análise, "Análise: título"; artigo, "Coluna: título".

| Rede | O que acontece | O que precisa |
| --- | --- | --- |
| X | Sai sozinho, com a foto e o link | X conectado no Buffer e `BUFFER_API_KEY` no Cloudflare |
| Instagram | Sai sozinho no feed, com o card 1080×1350 (`/insta/<número>.jpg`) e a linha fina na legenda | Instagram **profissional** (criador ou empresa) conectado no mesmo Buffer. Sem conexão, o robô não faz nada |
| Canal do WhatsApp | O robô manda o texto pronto no Telegram; é só copiar e colar | Não achamos API oficial para Canal. Robô não oficial pode derrubar o número: não usar |

Quais matérias vão para o Instagram: `INSTAGRAM_POSTA`, em `worker/comum.js` (`destaques` = manchetes, análises e colunas; `todas`; `nada`). Se alguma rede falhar, o robô manda o post pronto para postar na mão.

**Dia de jogo e pós-jogo (sem aprovação):**

1. Às 8h do dia de jogo (jogo à 0h de quinta conta como quarta), `scripts/dia-de-jogo.mjs` publica a notícia "Onde assistir", com horário, TV, desfalques, campanhas, líderes e retrospecto, tudo da ESPN. Até o jogo começar, ela se atualiza se os desfalques ou a TV mudarem. Se alguém da equipe já publicou um "Onde assistir" daquele jogo, vale o da equipe. Para editar a automática na mão, apague a linha `automatica: true` do arquivo.
2. Quando a notícia entra no ar, o robô posta o card de dia de jogo no X e no Instagram e manda no Telegram o texto do canal do WhatsApp.
3. Quando a partida acaba, o robô percebe em até 5 minutos, chama a automação, e o card de pós-jogo sai assim que os números entram no site.

Quem faz: `src/lib/jogos.ts` (textos), `src/lib/card-jogo.ts` (artes; o tema de Natal está em `temaDoJogo`) e `worker/jogos.js` (relógio de 5 em 5 minutos). No Telegram, `/jogos` mostra o que vem aí e `/jogos desligar` para os posts (a notícia continua saindo no site). `/jogos refazer` posta de novo o card de um jogo que já saiu, depois que você apagar o antigo. A TV vem de `src/data/tv-brasil.json`; se um jogo não estiver lá, a notícia diz que o canal não está confirmado e indica o NBA League Pass.

Para mandar ao Instagram uma matéria que já está no ar, o Pedro escreve no Telegram `/instagram https://www.showtimebrasil.com/n/1022/` (vale para as 30 mais novas). O comando manda na hora: repetir o comando repete o post.

## Caixa de pautas (link do celular vira matéria)

Viu uma notícia de insider no celular? Mande o link para o robô **Pauta Showtime** no Telegram. O Claude escreve a matéria sozinho, ela chega no seu Telegram e você aprova com um toque. Funciona com o computador desligado e serve para a diretoria toda. Custo: zero (Telegram, Cloudflare e a sua assinatura do Claude).

**Para quem manda (uns 20 segundos):**

1. Mande para o robô o que tiver, em quantas mensagens quiser, em qualquer ordem. **O link é opcional.**
   - 🔗 um **link** (no X: **Compartilhar → Telegram → Pauta Showtime**, ou copie e cole);
   - 🎙️ um **áudio** ou ✍️ um **texto** explicando a pauta, por exemplo "faz a matéria de onde assistir Pacers x Lakers" (o robô transcreve o áudio);
   - 📄 um **documento Word ou PDF** com um texto pronto (até 20 MB). Texto de alguém da diretoria é revisado, não reescrito: as ideias e a opinião continuam do autor;
   - 📸 uma **foto** para a manchete.
2. Toque no tipo (**Notícia, Análise, Artigo**) e em **quem assina**. Pronto: "Pauta nº X enviada!".

Sem foto? A automação escolhe pela regra do manual (imagem do post, logo, ou foto livre nova). **Toda matéria sai com foto.** Quem mandou a pauta é avisado quando ela vira matéria e quando é publicada.

**Para você, que aprova (tudo no Telegram):**

1. Em uns 5 a 10 minutos chega a matéria pronta: foto, título, linha fina, texto completo, o post do X para copiar e o que o Claude achou que vale conferir.
2. Embaixo, três botões:
   - ✅ **Publicar** (pede confirmação). Em 2 minutos está no ar, e o robô manda o link curto e o post do X.
   - ✏️ **Ajustar**: responda por texto ou 🎙️ áudio, do jeito que falaria com um redator ("encurta o título e tira o último parágrafo"), ou mande uma 📸 foto nova. Em uns 5 minutos chega a versão nova.
   - 🗑️ **Descartar** (pede confirmação).

**Nada vai ao ar sem o seu Publicar.** Você nunca precisa abrir o GitHub.

A página `www.showtimebrasil.com/pauta/` continua funcionando como reserva (sem áudio nem foto); a matéria dela também chega no seu Telegram.

**Preparação (uma vez só):**

1. [x] App do Claude instalado no repositório (21/12/2026).
2. [x] Chave da assinatura guardada no GitHub como `CLAUDE_CODE_OAUTH_TOKEN` (21/12/2026). Para gerar de novo: no PowerShell, `npx.cmd -y @anthropic-ai/claude-code setup-token`. **Nunca mande essa chave para ninguém, nem para o Claude no chat.**
3. [x] Chave do GitHub `Pauta do site` e segredos `GITHUB_TOKEN` e `CODIGO_PAUTA` no Cloudflare (21/12/2026).
4. **Dar mais duas permissões à chave do GitHub** (o Publicar e o Descartar precisam): GitHub → foto no canto → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Pauta do site → Edit**. Em **Repository permissions**, deixe **Issues**, **Pull requests** e **Contents** em **Read and write** → **Update**. A chave continua a mesma; não precisa mexer no Cloudflare.
5. **Criar o robô:** no Telegram, procure **@BotFather** (tem o selo azul) → **Start** → mande `/newbot`.
   - Nome: `Pauta Showtime`.
   - Usuário: um nome terminado em `bot`, por exemplo `PautaShowtimeBot` (se estiver ocupado, tente `PautaShowtimeBrasilBot`).
   - O BotFather responde com a **chave do robô** (algo como `123456:ABC...`). **Não mande essa chave para ninguém, nem para o Claude no chat.**
   - Opcional: `/setuserpic` para pôr o logo como foto do robô.
6. **Guardar a chave do robô em dois lugares**, com o nome `TELEGRAM_BOT_TOKEN`:
   - **Cloudflare:** Workers e Pages → `showtime-brasil-site` → **Configurações → Variáveis e segredos → Adicionar**, tipo **Segredo**.
   - **GitHub:** repositório → **Settings → Secrets and variables → Actions → New repository secret**.
7. **Ligar o robô:** abra no navegador `https://www.showtimebrasil.com/api/telegram/ligar?codigo=` seguido do código da diretoria. Tem que aparecer "Robô ligado!". (Pode abrir de novo sem medo; refaça depois de cada mudança no robô que peça isso.)
8. **Você entra primeiro:** no Telegram, abra o robô → **Start** → mande `/entrar` seguido do código → toque em **Pedro Xerebeu**. Assim as matérias chegam para você aprovar.
9. **A diretoria entra:** cada um instala o **Telegram** (App Store ou Play Store), abre o link `t.me/` + usuário do robô (por exemplo `t.me/PautaShowtimeBot`), toca em **Start**, manda `/entrar` + código e toca no próprio nome. Cada nome só pode ser usado por uma pessoa.

Se o código vazar, troque `CODIGO_PAUTA` no Cloudflare e mande o novo para o pessoal (quem já entrou continua dentro).

**Detalhes técnicos:** o robô fica em `worker/telegram.js` (Cloudflare Worker), com a memória num Durable Object (`worker/estado.js`) e o áudio transcrito pelo Whisper do Workers AI (grátis até uns 200 minutos de áudio por dia). A pauta vira uma issue no GitHub, como antes. A automação (`.github/workflows/pauta.yml`) baixa a foto enviada (`scripts/anexos-pauta.mjs`), chama o Claude, que segue `.github/MANUAL-DE-REDACAO.md` (edite o manual para mudar o estilo), e no fim `scripts/avisar-pauta.mjs` marca a matéria para publicar e manda tudo para o seu Telegram. O botão Publicar não usa merge: monta um commit novo no main com os arquivos do pedido, junta só as fotos novas ao banco de fotos (assim nunca dá conflito) e põe a hora da publicação na matéria; o Ajustar vira comentário no pedido de publicação, que dispara o job "ajustar". A lista de nomes vem de `src/data/autores.json`. A matéria da pauta nº N ganha o link curto `/n/(1000 + N)/`. Cada pauta gasta um pouco do limite de uso da sua assinatura do Claude.
## Pendências do Pedro

- [x] Conta do GitHub e repositório `lashowtimebrasil/showtime-brasil-site` (21/12/2026).
- [x] Domínio: `showtimebrasil.com`, comprado na HostGator em 21/12/2026.
- [x] Domínio apontado para o Cloudflare e site no ar em www.showtimebrasil.com (21/12/2026). Sem www leva para o www.
- [x] Hospedagem: Cloudflare Workers (projeto `showtime-brasil-site`), cada push no main publica.
- [x] **Sempre usar HTTPS** ligado no Cloudflare (23/12/2026).
- [ ] Rodar o Action uma vez à mão (Actions → Dados e publicação → Run workflow) e conferir em Settings → Actions → General se está "Read and write permissions".
- [x] Google Search Console: propriedade de domínio verificada e os dois sitemaps enviados (23/12/2026).
- [ ] Desligar as prévias de ramos no Cloudflare (Configurações → Build → controle de ramificação → desmarcar os builds de ramos que não são de produção). Elas falham desde que o robô ganhou memória própria e só deixam um X vermelho nos pedidos; a publicação de verdade não é afetada.
- [ ] Robô do Telegram: permissões da chave do GitHub, criar o robô no @BotFather, guardar a chave no Cloudflare e no GitHub, ligar e entrar (seção "Caixa de pautas", passos 4 a 9).
- [x] Cloudflare Web Analytics (estatística sem cookie, para o mídia kit): ligado, conferido em 23/12.
- [x] Google Analytics: ligado com o código `G-LLTHJGYRDL` (23/12), com aviso de cookies.
- [x] Links dos grupos do WhatsApp do Showtime e do LA Brazucas (21/12).
- [x] Confirmar os @ depois da troca de nomes de 21/12: YouTube @Showtime_Brasil, X @showtime_brasil, Instagram e TikTok @showtimebrasil.ofc. O link do Spotify também já está no site.
- [ ] Logo em alta resolução (hoje o site usa o `LOGO 2026.png`, de 640 px).
- [ ] Ligar o e-mail `contato@showtimebrasil.com` no Cloudflare Email Routing (passo 3).
- [ ] Números do mídia kit (depois de um mês de Web Analytics).
- [x] Quatro notícias, uma análise e um artigo publicados (saíram do rascunho em 21/12/2026).
- [ ] AdSense (passo 6). Em 23/12 o Pedro decidiu manter as fotos de terceiros, com a fonte no crédito. Isso pesa contra na análise do AdSense e pode dar problema depois de aprovado: pedir ou não é decisão dele, sabendo disso.

## Para quem for mexer no código

- `src/lib/espn.js`: leitura e tradução dos dados da ESPN. Usado pelo script das Actions e pelo navegador.
- `scripts/atualizar-dados.mjs`: grava `src/data/lakers.json`, `classificacao.json`, `placares.json` e `jogos/<id>.json`. Se a ESPN falhar, os arquivos antigos ficam.
- `src/content.config.ts`: campos das notícias e episódios (inclui a regra da foto obrigatória).
- `scripts/foto.mjs`: busca de fotos livres no Wikimedia Commons e banco de fotos.
- `.github/workflows/site.yml`: a automação.
- Os endpoints da ESPN são públicos, mas não oficiais. Se um dia mudarem, o site continua de pé com os últimos dados e só o script precisa de ajuste.
