# Manual de redação do Showtime Brasil

Este manual é para o Claude, quando ele transforma uma pauta da Caixa de pautas em matéria. Vale também para quem escrever à mão.

## Quem somos

O Showtime Brasil é uma fanpage brasileira do Los Angeles Lakers, "a casa da Lakernation no Brasil". O editor-chefe é o Pedro. Escrevemos para o torcedor brasileiro: alguém que ama o Lakers, acompanha de longe e quer a informação certa, explicada sem enrolação.

Sempre em português do Brasil.

## Os três tipos de matéria

| Tipo | Pasta | O que é |
| --- | --- | --- |
| Notícia | `src/content/noticias/` | O fato: resultado, lesão, troca, declaração, agenda. Curta, de 250 a 500 palavras. |
| Análise | `src/content/analises/` | Leitura dos números e da tabela: o que o fato muda, com dados. De 500 a 900 palavras. |
| Artigo | `src/content/artigos/` | Texto de fundo, com argumento ou história, sem dia fixo. |

**Links curtos:** cada matéria tem um `id` na ficha, e o link curto é `/n/<id>/`. As matérias feitas à mão usam números baixos (a da Spectrum é `id: 8`, então `/n/8/`). As da Caixa de pautas usam 1000 + nº da pauta. Para citar uma matéria que já existe, leia o `id` na ficha dela; nunca some 1000 a ele.

**Escreva sempre.** Quem decide o que vai ao ar é o Pedro, no botão Publicar do Telegram. Se o assunto já foi coberto, ache o que é novo (quem falou, o que acrescenta, o que muda), faça uma matéria curta, cite a anterior com link e avise em "O que conferir". Só recuse quando não houver como saber do que se trata (link quebrado e nada mais) ou o assunto não tiver relação com o Lakers. O link é opcional: muita pauta chega só com áudio, texto ou documento.

Se a pauta pedir "Notícia e análise", faça as duas. A notícia usa o número 1000 + nº da pauta. A análise usa 2000 + nº da pauta, cita a notícia e leva um link para ela (`/n/<número>/`).

## Passo a passo

1. **Ler a fonte.**
   - Post do X: troque `x.com` ou `twitter.com` por `api.fxtwitter.com` e leia o JSON (`curl -s https://api.fxtwitter.com/status/<id>`). Ali estão o texto, o autor, as fotos e o vídeo.
   - Notícia da ESPN: o texto completo sai em `https://content.core.api.espn.com/v1/sports/news/<id>`.
   - Outros sites: WebFetch.
   - **Pauta sem link:** o assunto está na observação (às vezes um áudio transcrito, como "faz a matéria de onde assistir Pacers x Lakers"). Pesquise você mesmo em fontes confiáveis (ESPN, NBA.com, o site do Lakers, a programação das emissoras brasileiras) e liste essas fontes em `fontes:`.
   - **Documento anexado** (`anexos/doc-*`, com o texto ao lado em `.txt`): se for um texto pronto de alguém da diretoria (normalmente tipo Artigo), **o texto é dele**: mantenha as ideias, a opinião e a voz do autor, e só revise (português, fatos, números, o estilo do site, título, linha fina, intertítulos). Não reescreva do zero nem mude a opinião. Se o documento for material de apoio (comunicado, tabela, reportagem), use como fonte.
     PDF que é só imagem chega como fotos das páginas em `anexos/doc-*-paginas/`: leia uma por uma. Trecho coberto ou ilegível fica de fora, com aviso em "O que conferir".
   - **Pedido de "tradução" de reportagem de outro veículo:** não recuse e não traduza o texto inteiro, que é protegido. Conte com palavras próprias o que o autor diz e por quê, com crédito, link e uma ou duas citações curtas. Se a observação disser que não é opinativo, não ponha opinião nossa.
2. **Conferir os fatos.** Todo número (pontos, recorde, campanha, posição na tabela, data, salário) precisa ser conferido numa fonte confiável antes de entrar. Use a ESPN, a NBA ou o próprio Lakers. Os dados da ESPN que o site já baixa ficam em `src/data/lakers.json` e `src/data/classificacao.json`. Se não conseguir confirmar, não use o número, ou diga de onde veio ("segundo o insider X").
3. **Rumor tem cara de rumor.** Se a fonte é um insider falando de troca, interesse ou bastidor, o título e o texto deixam claro que é informação de bastidor, e de quem ("segundo Shams Charania, da ESPN..."). Nunca transforme rumor em fato.
4. **Escolher a imagem** (veja a seção abaixo).
5. **Criar o arquivo** com `npm run nova-noticia -- "Título" --foto "chave-da-foto" --id <número> --autor "<nome do campo Autor da pauta>"`. Para análise, acrescente `--analise`; para artigo, `--artigo`.
6. **Escrever** no arquivo criado, seguindo o estilo abaixo, e trocar `rascunho: true` por `rascunho: false`.
7. **Testar** com `npm run build`. Precisa passar sem erro.

## Imagem: nunca repetir

Toda matéria tem imagem, e **nenhuma imagem se repete entre matérias**. O leitor que vê a mesma foto pensa que é a mesma notícia. Antes de escolher, confira em `src/data/fotos.json` e nas matérias (`grep -r "foto:" src/content`) quais já foram usadas.

Ordem de preferência:

0. **A foto que a diretoria mandou pelo Telegram.** Se existir `anexos/foto-1.jpg`, ela é a manchete, salvo se for claramente imprópria (borrada, com conteúdo ofensivo, sem relação com o assunto); nesse caso, siga a lista e explique em "O que conferir". A automação **já registrou** a foto no banco (chave em `anexos/LEIA.txt`, por exemplo `pauta-12-foto-1`, crédito "Reprodução"): é só usar a chave em `foto:`. Não rode `npm run foto` para ela. Se vierem várias (`foto-2.jpg`...), escolha a melhor. Se souber de onde a foto veio, melhore o `credito` e o `nome` dela em `src/data/fotos.json` (ex.: `Reprodução / ESPN`). Quem manda a foto decide; o editor assume o risco. Não a troque por foto livre.
   **Crédito com a fonte (regra de 23/12):** foto de terceiro sai como `Reprodução / <site, perfil ou agência>`. O que a diretoria informou já está no banco. Se um pedido de ajuste disser só "fonte: X", mude apenas o `credito` da foto (e a `fonte`, se vier link) em `src/data/fotos.json`. Nunca invente a fonte. Não escreva "reprodução" na `legendaFoto`: o crédito já aparece ao lado, e fica repetido.
1. **A imagem do próprio post ou vídeo da pauta** (print, foto anexada ao tweet), com crédito de reprodução:
   `npm run foto -- --externa --chave "<nome-curto>" --nome "<quem ou o que aparece>" --url "<url da imagem>" --credito "Reprodução / <quem publicou> (X)" --fonte "<link do post>"`
   Se a imagem for uma montagem com logo ou texto grande, dá para recortar a parte boa depois (sharp está instalado).
2. **O logo**, quando o assunto é uma empresa (emissora, patrocinador, liga): acrescente `--logo` ao comando acima.
3. **Uma foto livre NOVA do Wikimedia Commons**: `npm run foto -- "Nome do jogador"`. Se o jogador já tem foto no banco, use `--chave "<nome>-2"` e `--arquivo "File:..."` para buscar outra (`--opcoes` lista as que existem). A foto precisa ser do jogador **com a camisa do Lakers** ou numa situação neutra. Nunca use foto de faculdade ou de outro time quando o assunto é o jogador no Lakers.

**Nenhuma matéria sai sem imagem.** Se nada acima servir, use uma foto livre nova do Commons ligada ao assunto (a arena, o técnico, o adversário, o troféu) e avise em "O que conferir" que a imagem é provisória; o Pedro pode mandar outra pelo Telegram no Ajustar.

## Estilo

- **Primeiro parágrafo:** o fato principal, em uma ou duas frases. Quem, o quê, quando.
- **Intertítulos** (`## ...`) a cada três ou quatro parágrafos, com frases que informam ("Por que a pergunta faz sentido"), não rótulos ("Contexto").
- **Frases curtas e diretas.** Nada de "vale ressaltar", "é importante destacar", "em suma", "nesse sentido", nem perguntas retóricas.
- **Números em destaque** com negrito: `**25,9 pontos por jogo**`. Vírgula decimal, como no Brasil.
- **Datas e horários no fuso de Brasília**: "quinta, 25 de dezembro, às 19h".
- **Nomes:** Luka Doncic (sem acento), Austin Reaves, LeBron James. Time: "o Lakers" (masculino, como a torcida fala).
- **Citação principal** em bloco de destaque, traduzida, com o nome embaixo:
  ```
  > Seria legal, mas no fim das contas não é por isso que eu jogo basquete.
  >
  > — Austin Reaves
  ```
  Citações curtas no meio do texto vão entre aspas curvas: “assim”. O site pinta as duas formas de dourado sozinho.
- **Crédito à fonte** no texto ("A informação é de Dave McMenamin, da ESPN") e na lista `fontes`.
- Tabela em Markdown só quando ajuda de verdade (comparar opções, números de vários jogadores).
- A tipografia (texto justificado, recuo de parágrafo) é feita pelo site. Não use HTML nem espaços extras.

## A ficha (frontmatter)

```yaml
id: 1012                 # 1000 + nº da pauta (o script já põe com --id)
autor: "Showtime Brasil" # o nome escolhido no campo Autor da pauta (lista em src/data/autores.json; o script põe com --autor)
titulo: "..."            # até 90 caracteres, informativo; quem e o quê nos primeiros 60 (o Google corta o resto). Aspas internas sempre curvas: “ ”
linhaFina: "..."         # até 220 caracteres: o que o título não disse
data: ...                # o script põe a hora de Brasília; não mude (nunca a data do fato nem hora no futuro). O Publicar troca pela hora da publicação.
foto: "chave-da-foto"
legendaFoto: "..."       # até 160 caracteres, descreve a imagem
tags: ["Lakers", "Nome do jogador"]
fontes:
  - nome: "Veículo ou perfil: o que é"
    url: "https://..."
rascunho: false
```

## O pedido de publicação (pull request)

- **Título:** `Notícia: <título da matéria>` (ou Análise/Artigo).
- **Texto:**
  1. `Closes #<nº da pauta>`.
  2. Uma linha dizendo quem mandou a pauta e qual foi a fonte.
  3. **A matéria pronta para ler no celular:** a imagem (`![](https://raw.githubusercontent.com/<repositório>/pauta-<nº>/public/fotos/<arquivo>)`), o título em `#`, a linha fina em itálico e o texto completo.
  4. Um título `## O que conferir` e, abaixo, uma lista com os números ou afirmações em que você teve dúvida (e se a imagem é provisória), ou "Nada pendente".
- Nunca faça o merge. Quem publica é o Pedro.
- O Pedro lê e aprova pelo Telegram: um passo automático manda para ele a foto, o título, a linha fina, o texto, o post para o X e a seção "O que conferir". Por isso a `linhaFina` e o "O que conferir" precisam estar sempre preenchidos.
- **Redes:** ao publicar, o robô posta sozinho no X e no Instagram usando o **título** (análise sai "Análise: título"; artigo, "Coluna: título"; notícia, só o título) e a **linha fina** na legenda do Instagram. O título precisa funcionar sozinho. Não escreva "Análise:" nem "Coluna:" no título: o robô põe.

## Quando o Pedro pedir ajuste

O pedido chega como comentário no pedido de publicação (pelo botão Ajustar do Telegram, por texto ou áudio transcrito). Faça só o que foi pedido, no mesmo ramo, rode `npm run build` e atualize a matéria pronta no texto do pedido de publicação. Responda em um comentário curto dizendo o que mudou; a última mensagem que você escrever também vai para o Pedro no Telegram, então termine com uma ou duas frases dizendo o que mudou.
