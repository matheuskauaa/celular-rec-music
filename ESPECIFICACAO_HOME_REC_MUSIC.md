# Especificação Visual e Funcional Completa — Home do REC Music

> **Como usar este documento:** copie e cole todo o conteúdo abaixo junto com o seu aplicativo atual (como o da versão antiga). Ele descreve **exclusivamente** a aparência visual, a organização, os textos, as interações e o comportamento real da Home atual do **REC Music**, sem termos técnicos de programação, para que a nova Home fique idêntica à versão final atual.

---

## Objetivo da Transformação

Transforme a página inicial antiga (que tinha o destaque cheio de textos abaixo do título, bloco "Em Alta no Altar" logo abaixo e grades simples em duas linhas como "Louvor da Última Semana" e "Clássicos Inesquecíveis") na nova **Home moderna do REC Music**, com:

- Visual limpo, sofisticado e cinematográfico, mantendo a identidade **preto/creme + laranja queimado**.
- **Modo Claro e Modo Escuro** completos, alternados pelo botão de lua/sol no topo.
- Experiência pensada separadamente para **celular** (minimalista, fácil de deslizar com o dedo) e para **notebook/computador** (com destaque clássico de capa + disco girando e setas de navegação).
- Todos os carrosséis **deslizando suavemente e livremente para os lados**, sem travar a rolagem vertical da página no celular e **sempre começando alinhados na esquerda** (nunca no meio nem no final).
- **Sem gradientes escuros/claros nas laterais dos carrosséis** — os cartões simplesmente surgem e saem limpos nas bordas.

---

## 1. Identidade Visual Global (Cores e Fontes)

### Paleta de Cores
- **Modo Claro:**
  - Fundo principal da página: creme quente bem suave (`#FAF7F5`).
  - Cartões e superfícies: branco (`#FFFFFF`) ou bege muito suave (`#EFEAE4`).
  - Texto principal: preto carvão (`#1A1817`).
  - Texto secundário: marrom acinzentado (`#4D4541`).
  - Laranja de destaque: laranja queimado (`#C2410C` / `#D94E18` / `#E85D24`).
- **Modo Escuro:**
  - Fundo principal da página: preto quente profundo (`#0F0D0C`).
  - Cartões e superfícies: grafite escuro quente (`#191614` / `#1D1916`).
  - Texto principal: branco levemente creme (`#F5F1ED`).
  - Texto secundário: bege acinzentado (`#A69D95`).
  - Laranja de destaque: laranja vibrante (`#FF7A45` / `#FF8A5B` / `#D94E18`).

### Regra de Ouro dos Títulos de Louvores (Medleys)
- Sempre que um louvor for um medley (mais de uma música unida), o sinal de **`+`** entre os nomes das músicas deve aparecer **em laranja** (`#E85D24`), dando destaque imediato à separação entre as faixas.
- **Todos os cartões da Home devem mostrar pelo menos 2 linhas do título** (em negrito/destaque, com boa leitura) sem cortar logo na primeira linha.

### Tipografia (Estilo das Letras)
- **Títulos do Destaque principal:** fonte bem forte, alta, compacta e sempre em letras maiúsculas (estilo pôster de impacto — Anton).
- **Títulos das seções da Home** (ex.: *Continue Ouvindo*, *Louvores Recentes*, *Top Mais Ouvidos*, *Ouça por Cultos*, *Ministros*, estilos e Mix): fonte moderna, limpa, em **negrito bem forte** e tamanho grande e destacado.
- **Etiquetas pequenas e datas/duração:** fonte condensada em maiúsculas (estilo Barlow Condensed).
- **Corpo de texto e nomes dos cantores:** fonte moderna e legível (estilo DM Sans).
- **Cartões de "Ouça por Cultos":** cada tipo de culto tem sua própria personalidade de letra (detalhada na Seção 5 abaixo).

### Regra da Logo Oficial da Igreja
- **No topo principal da Home:** a logo circular da Igreja Reviver Em Cristo permanece **no tamanho normal**, bem nítida e destacada.
- **Quando uma capa de louvor ainda está carregando ou não existe imagem:** mostrar um fundo escuro quente discreto com a **logo da igreja centralizada e cerca de 50% menor** (suave e elegante, nunca ocupando o cartão inteiro como antes).

---

## 2. Cabeçalho Superior (Sobreposto ao Destaque)

Fica posicionado no topo do destaque, com uma sombra degradê sutil do preto para o transparente apenas para garantir leitura:

- **Lado esquerdo:**
  1. **Logo circular da Igreja Reviver Em Cristo** (tamanho normal) — ao tocar, abre o popup com informações da igreja.
  2. **Botão circular de tema (Lua / Sol)** — alterna instantaneamente entre Modo Claro e Modo Escuro com aparência de vidro escuro translúcido sobre o destaque.
- **Lado direito:**
  - Marca **`REC MUSIC`** em destaque (com **`REC`** em laranja e **`MUSIC`** em branco) e abaixo o subtítulo **`Igreja Reviver Em Cristo`** em tamanho menor. Ao tocar, também abre o popup da igreja.

---

## 3. Menu Inferior Flutuante (Navegação Principal)

Fixo na parte de baixo da tela, centralizado, em formato de cápsula bem arredondada com efeito de vidro fosco translúcido (claro no modo claro, escuro no modo escuro) e sombra suave. Possui **4 abas em grade igual**:

1. **Principal** (ícone de casa) — volta para a Home.
2. **Busca** (ícone de lupa) — abre a tela de busca/exploração.
3. **Rádio** (ícone de rádio) — inicia imediatamente o modo Rádio com música aleatória (respeitando os cantores preferidos).
4. **Conta** (ícone de pessoa) — abre o perfil deste dispositivo.

A aba ativa ganha um fundo arredondado em destaque (branco translúcido no modo claro; grafite translúcido no modo escuro) com ícone e texto em laranja.

---

## 4. Ordem Exata das 9 Seções da Home (De Cima para Baixo)

A página inicial segue **rigorosamente** esta ordem:

1. **Destaques** (banner principal no topo)
2. **Continue Ouvindo** (bandeja compacta com até 8 capas + popup expansível)
3. **Louvores Recentes**
4. **Top Mais Ouvidos** (faixa em destaque com gradiente laranja e números grandes vazados)
5. **Ouça por Cultos** (cartões com identidades tipográficas exclusivas)
6. **Estilo com mais louvores** (ex.: Clássico ou Contemporâneo — dinâmico conforme o catálogo)
7. **Ministros** (fotos circulares dos cantores/ministros)
8. **Segundo estilo com mais louvores** (dinâmico conforme o catálogo)
9. **Mix do Pr. Vinícius Diniz** (lista em 3 linhas rolável para o lado)

> **Importante:** há um espaço generoso e confortável entre cada seção, e espaço extra abaixo da última seção para que o menu inferior flutuante e o miniplayer nunca cubram o conteúdo.

---

## 5. Detalhamento Visual e Funcional de Cada Seção

### Seção 1 — Destaques (Banner Principal)
Exibe até **8 louvores mais recentes** em carrossel, com **troca automática a cada 7 segundos**. Funciona com toque/deslize no celular, **clique e arraste com o mouse** no computador e setas laterais no desktop.

> **Proteção de rolagem no celular:** o gesto no banner só troca de slide quando o movimento do dedo for claramente horizontal, para nunca travar a rolagem vertical da página.

#### Aparência no Celular (Minimalista)
- Altura grande e marcante, ocupando cerca de 72% da altura da tela (entre 540px e 670px), com a foto do ministro/louvor preenchendo tudo.
- **Gradiente escuro na parte inferior mais suave e elegante** (cerca de 80% no rodapé subindo suave até sumir), garantindo leitura perfeita do título sem agredir a foto.
- Conteúdo centralizado na parte inferior, com **margens laterais bem confortáveis** e bom respiro para títulos longos:
  1. **Título do louvor em maiúsculas** (grande, forte, centralizado, sinal **`+`** em laranja).
  2. **Apenas 2 cápsulas arredondadas com efeito de vidro fosco translúcido** lado a lado:
     - Cápsula 1: **Tipo de culto** (ex.: *Culto de Ensino*).
     - Cápsula 2: **Data relativa padronizada** (ex.: *Gravado há 3 dias*).
     - **Não mostrar** texto de "X louvores neste medley", nome do cantor nem duração nesta versão mobile.
  3. **Linha de botões:**
     - Botão principal grande arredondado em **branco** com ícone de Play e texto **"Ouvir Agora"** em preto.
     - Ao lado direito, botão circular em vidro fosco com ícone **`+`** (vira **laranja com ícone de ✓** quando o louvor já estiver favoritado).
  4. **Indicadores (bolinhas):** alinhados abaixo dos botões — o destaque atual aparece como um traço branco alongado e os demais como pequenos pontos translúcidos.

#### Aparência no Notebook / Computador (Estrutura Clássica Restaurada)
- Fundo preenchido com a foto do destaque bem ampliada, desfocada e escurecida com degradê suave da esquerda para a direita.
- **Setas circulares laterais** (`<` e `>`) nas bordas da tela para trocar manualmente.
- Layout dividido em **duas colunas**:
  - **Coluna da esquerda (informações e ações):**
    1. Linha superior laranja em maiúsculas: **`[TIPO DO CULTO] · EM DESTAQUE (1/8)`**.
    2. **Título bem grande e em maiúsculas** (sinal **`+`** em laranja).
    3. Linha única de informações abaixo do título: **`[Nome do Cantor] · [Estilo] · Gravado há X dias · [MM:SS]`** (com o nome do cantor em negrito).
    4. Linha de ação: botão laranja sólido bem destacado **`▶ OUVIR AGORA`** e, logo ao lado em texto suave, a contagem: **`1 louvor neste momento`** ou **`X louvores neste medley`**.
    5. Abaixo do botão, linha de controles alinhada à esquerda: botão circular **`<`**, indicadores (o ativo como traço laranja alongado e os outros como pontos cinzas) e botão circular **`>`**.
  - **Coluna da direita (capa + disco de vinil):**
    - Capa do louvor com cantos arredondados e sombra forte, com botão circular de Play no canto superior direito e nome do ministro em laranja no rodapé da capa.
    - **Disco de vinil escuro saindo por trás da capa pela direita**, girando lentamente em loop contínuo (pausado automaticamente no modo **Lite**), com miolo laranja exibindo "REC Music" e o nome do cantor.

---

### Seção 2 — Continue Ouvindo
Só aparece quando existem louvores iniciados e ainda não concluídos (mostra **até 8 louvores** mais recentes em andamento).

- **Título:** **`Continue Ouvindo`** (simples, sem seta).
- **Visual recolhido na Home:** uma única bandeja horizontal com cantos bem arredondados e fundo suave (bege claro no modo claro, grafite escuro no modo escuro), contendo **miniaturas verticais compactas** lado a lado.
  - Cada capa tem uma **barra fininha laranja na borda inferior** indicando o progresso já ouvido.
  - Rola livremente para os lados (um único contêiner de rolagem, sem travamento) e **sempre começa na esquerda**.
  - **Sem** gradientes nas bordas laterais.
- **Ao tocar em qualquer capa (Popup Expandido):**
  - Abre uma tela sobreposta escura com fundo desfocado e animação suave de crescimento.
  - No topo: título **`Continue Ouvindo`**, setas `< >` no computador e botão **`X`** para fechar (também fecha clicando fora ou apertando `Esc`).
  - No centro: **carrossel horizontal grande e deslizável** (funciona com dedo e com mouse) já posicionado exatamente na capa que a pessoa clicou.
  - Cada cartão expandido é vertical, grande, com cantos arredondados e degradê escuro na base mostrando **apenas o título (até 2 linhas, com `+` laranja)** e o **tempo ouvido / tempo total** (ex.: `02:14 / 09:17`) — **sem números de ranking**.
  - Ao tocar no cartão expandido, fecha o popup e retoma o louvor exatamente do minuto onde parou.

---

### Seção 3 — Louvores Recentes
Mostra os louvores gravados nos últimos 7 dias (se não houver nenhum nesse período, exibe os 8 mais recentes).

- **Cabeçalho:** **`Louvores Recentes >`** (ao tocar, abre a página de **Novidades** descrita na Seção 7 deste documento). No computador exibe setas circulares `< >` à direita.
- **Cartões em carrossel horizontal:**
  - Formato retangular largo e alto (mostrando cerca de 1 cartão e um pedaço do próximo no celular), com cantos bem arredondados.
  - Foto do cantor/louvor preenchendo todo o cartão.
  - Na parte inferior, um **retângulo interno com efeito de vidro fosco escuro e borda sutil**, contendo:
    - **Título em negrito forte com até 2 linhas** (com o `+` em laranja).
    - Logo abaixo: **`[Nome do Cantor] · Gravado há X dias`**.
    - À direita: botão circular **branco** com ícone de Play escuro.
- **Ao tocar em um cartão:** abre e reproduz o louvor montando automaticamente a fila na **ordem cronológica** (dos mais recentes para os mais antigos).

---

### Seção 4 — Top Mais Ouvidos
Faixa de grande destaque visual na Home exibindo os **10 louvores mais ouvidos da semana** (baseado nas reproduções reais da semana; completa com os mais recentes se ainda houver menos de 10).

- **Fundo especial da seção inteira:** faixa horizontal com **gradiente laranja quente elegante e sofisticado**, bem evidente para destacar esta seção das demais:
  - No Modo Claro: pêssego/laranja suave luminoso no topo (`#FFD8BC` → `#FFE9D8`) desvanecendo suavemente para o creme da página, com bordas sutis em tom laranja.
  - No Modo Escuro: laranja queimado bem profundo e chique (`#421B0A` → `#261209`) desvanecendo para o preto da página.
- **Cabeçalho:** apenas **`Top Mais Ouvidos`** em negrito forte — **sem ícone de foguinho**. No computador exibe setas circulares `< >` à direita.
- **Cartões em carrossel horizontal (estilo ranking):**
  - Ao lado esquerdo/por trás de cada cartão, um **número gigante vazado com contorno laranja** (`1`, `2`, `3` ... `10`), bem alinhado verticalmente e contido dentro da faixa (sem deixar o carrossel rolar para cima e para baixo).
  - Cartão vertical grande (no celular mostra cerca de 1,3 cartão por tela para valorizar o destaque), com cantos arredondados e sombra alaranjada elegante.
  - Degradê escuro na base da foto com o **título em negrito forte (até 2 linhas, `+` laranja)** invadindo de forma elegante a parte inferior da imagem, e o **nome do cantor** logo abaixo.
- **Rolagem:** exclusivamente horizontal e fluida — **nunca** pode ficar deslizando para cima e para baixo.

---

### Seção 5 — Ouça por Cultos
Agrupa automaticamente todos os louvores pelos tipos de culto cadastrados, ordenados do que tem mais gravações para o que tem menos.

- **Cabeçalho:** **`Ouça por Cultos`**. No computador exibe setas circulares `< >` à direita.
- **Carrossel horizontal:** **sempre começa alinhado na esquerda**, tanto no celular quanto no notebook.
- **Cartões retangulares horizontais (16:10)** com cantos arredondados e **identidade visual própria para cada culto** (usando apenas o nome curto do culto, sem o prefixo "Culto de/da/do"):
  - **Avivamento:** fundo em degradê terracota/marrom escuro quente, letra **Oswald maiúscula bem forte** em pêssego claro.
  - **Celebração:** fundo em degradê azul petróleo escuro, letra **Caveat cursiva/manuscrita grande** em branco.
  - **Ensino:** fundo em degradê verde musgo/chumbo escuro, letra **Playfair Display editorial em itálico** em tom creme claro.
  - **Santa Ceia / Ceia:** fundo em degradê vinho escuro, letra **Space Grotesk geométrica maiúscula** em rosa muito claro.
  - Outros cultos extras recebem combinações alternativas escuras elegantes.
- **Ao tocar em um culto:** escolhe um louvor daquele culto e inicia uma **fila embaralhada contendo apenas louvores daquele tipo de culto**.

---

### Seções 6 e 8 — Os Dois Estilos com Mais Louvores
A Home calcula automaticamente quais são os **2 estilos musicais com mais gravações** (por exemplo: *Clássico* na Seção 6 e *Contemporâneo* na Seção 8) e coloca a seção de **Ministros** entre eles.

- **Regra para não repetir capas na Home:** os louvores que já estão visíveis em **Louvores Recentes** ou no **Top Mais Ouvidos** são automaticamente retirados dessas duas fileiras de estilo, evitando repetição desnecessária; o segundo estilo também não repete itens do primeiro. A ordem é embaralhada a cada carregamento para sempre renovar a descoberta.
- **Cabeçalho:** nome do estilo (ex.: **`Clássico >`**) — ao tocar, abre a página de exploração já na aba de **Estilos**. No computador exibe setas circulares `< >` à direita.
- **Cartões quadrados em carrossel horizontal:**
  - Foto quadrada com cantos arredondados e borda sutil.
  - Abaixo da foto, **título em negrito forte com espaço reservado para 2 linhas completas** (com o **`+`** em laranja), garantindo alinhamento perfeito entre todos os cartões.

---

### Seção 7 — Ministros
Lista todos os cantores/ministros cadastrados, ordenados de quem tem mais louvores para quem tem menos.

- **Cabeçalho:** **`Ministros >`** (ao tocar, abre a página de exploração já na aba de **Ministros**). No computador exibe setas circulares `< >` à direita.
- **Carrossel horizontal:** **sempre começa alinhado na esquerda**, tanto no celular quanto no notebook.
- **Visual de cada item:** foto **circular grande** (106px no celular, 122px no computador), com borda suave e realce laranja ao passar o mouse, e **nome do ministro em negrito** centralizado abaixo (até 2 linhas).
- **Ao tocar:** abre a página individual daquele ministro/cantor.

---

### Seção 9 — Mix do Pr. Vinícius Diniz
Reúne todos os louvores ministrados pelo Pr. Vinícius Diniz, do mais recente para o mais antigo.

- **Cabeçalho:** **`Mix do Pr. Vinícius Diniz >`** (ao tocar, abre o perfil do Pr. Vinícius Diniz). No computador exibe setas circulares `< >` à direita.
- **Visual em grade horizontal de 3 linhas fixas:**
  - Os itens ficam empilhados em **colunas de 3 faixas cada**, deslizando para o lado.
  - Cada linha tem altura uniforme, **sem recuo negativo que corte a borda esquerda**, com:
    - Miniatura quadrada com cantos arredondados à esquerda.
    - À direita: **título em negrito forte (até 2 linhas, `+` laranja)** e abaixo **`[Estilo] · [MM:SS]`**.
    - Linha divisória sutil na parte inferior de cada item.
- **Ao tocar em qualquer faixa:** começa a tocar aquela faixa e monta a fila seguindo a **lista completa do Mix**.

---

## 6. Padronização de Datas e Comportamento Geral de Interação

- **Datas relativas em todo o site:** sempre no formato único **`Gravado há X dias`** (nunca usar variações como *"Publicado há"*, *"Há X dias"* ou *"Culto há"*).
- **Duração única:** cabeçalho e faixa/cartão sempre mostram exatamente a mesma duração total do louvor/medley.
- **Deslize fluido no celular e no computador:**
  - No celular: rolagem horizontal **totalmente livre e nativa** (com inércia suave, sem "agarrar" o dedo, sem ímã forçado travando no cartão e sem bloquear a rolagem vertical da página).
  - No computador/notebook: funciona **clicando e arrastando com o mouse** em qualquer carrossel e no destaque, além das **setas circulares `< >`** no cabeçalho de cada seção.
  - **Início garantido na esquerda:** todo carrossel inicia exatamente na primeira posição à esquerda, tanto no celular quanto no notebook.
  - **Sem gradientes nas laterais** dos carrosséis.
- **Animação leve ao rolar:** no modo **Ultra**, cada seção aparece suavemente deslizando levemente para cima ao entrar na tela. No modo **Lite**, a animação é desativada para máxima velocidade.
- **Menu rápido (pressionar e segurar no celular / botão direito no mouse):** disponível nos cartões de louvor e no destaque.
- **Tocar diretamente em um louvor:** sempre reproduz aquele louvor imediatamente, mesmo que o cantor não esteja nos preferidos da pessoa. (O filtro de cantores preferidos atua apenas em rádio, reprodução automática e filas automáticas.)

---

## 7. Páginas e Popups Conectados Diretamente à Home

### A) Página de Novidades (aberta ao tocar em `Louvores Recentes >`)
Visual de lista de músicas limpa e organizada, agrupando os louvores **por culto** (do mais recente para o mais antigo):

- **Topo:** título **`Novidades`**, subtítulo **`Agrupado por culto do mais recente para o mais antigo`** e um **botão discreto `"Ouvir nesta ordem"`**.
- **Cabeçalho de cada grupo (culto):**
  - Esquerda: **`[Tipo do Culto] ([Turno]) · [Data]`** (exemplo: *Culto de Ensino (Manhã) · 15/12/2026*).
  - **Regra fixa de turno:** **`Culto de Ensino`** é sempre **`Manhã`**; todos os outros tipos de culto são sempre **`Noite`**.
  - Direita: contagem discreta entre parênteses — **`(X louvores)`**.
- **Linhas dentro de cada grupo:**
  - Miniatura quadrada arredondada à esquerda.
  - Centro: **título em negrito (com `+` laranja)** e **nome do cantor** logo abaixo.
  - Direita: duração **`MM:SS`** alinhada à direita.
- **Ao tocar em qualquer louvor da lista:** começa a tocar imediatamente e a fila segue **exatamente a ordem desta lista**.

### B) Popup de Primeira Visita (Boas-Vindas)
- Na primeira visita ao site, abre um popup limpo e amigável perguntando **apenas o nome da pessoa** (título *"Como podemos te chamar?"*, campo de nome e botões *"Continuar"* / *"Agora não"*).
- **Não** mostra mais a grade de cantores na entrada inicial — por padrão todos os cantores começam liberados.

### C) Botão e Popup de Configurações (na página `Conta`)
- Não fica mais uma seção grande de configurações aberta no final da página de perfil.
- No cabeçalho do perfil em **`Conta`**, há um botão **`Configurações`** (com ícone de engrenagem).
- Ao tocar, abre um **popup modal** com 4 opções:
  1. **Preferências de cantores:** botão *"Editar"* que abre a **grade de 3 colunas com fotos arredondadas dos cantores** para marcar/desmarcar quem aparece na rádio, reprodução automática e filas.
  2. **Performance:** exibe o modo detectado no aparelho e permite escolher entre **`Automático`**, **`Lite`** ou **`Ultra`**.
  3. **Instalar app Android (.apk):** leva ao guia passo a passo de instalação.
  4. **Excluir perfil:** com confirmação dentro do próprio popup (sem caixa de alerta do navegador), removendo nome, histórico, favoritos e preferências locais.

### D) Detecção Inteligente de Performance (`Lite` / `Ultra`)
- O modo **`Ultra`** mantém efeitos de vidro fosco, animações suaves de entrada e disco de vinil girando.
- O modo **`Lite`** desativa desfoques pesados, disco girando e animações para deixar tudo rápido em aparelhos fracos.
- A detecção automática só ativa **`Lite`** em casos realmente leves/limitados (Smart TVs, modo de economia de dados ativo, conexão 2G ou aparelhos com hardware realmente baixo) — **não** rebaixa computadores Windows/Mac/Linux bons para `Lite` apenas por preferência de movimento reduzido do sistema ou memória relatada pelo navegador.

---

## Resumo Rápido do Que Muda em Relação à Home Antiga (das Imagens)

| Antes (Home Antiga) | Agora (Home Atual) |
|---|---|
| Destaque mobile cheio de texto (estilo, cantor, data, duração, "2 louvores neste medley") | Mobile minimalista: título centralizado, **2 cápsulas de vidro** (tipo de culto + *Gravado há X dias*), botão branco **Ouvir Agora** + `+`, sem texto de medley |
| Destaque desktop simples | Desktop clássico restaurado: etiqueta laranja no topo, título grande, metadados em 1 linha, botão laranja **Ouvir Agora** + contagem, controles `< •••• >` abaixo e **disco de vinil girando** atrás da capa |
| Sem seção de Continue Ouvindo compacta | Bandeja compacta com até **8 capas** + barra laranja de progresso + **popup expandido deslizável** ao tocar |
| Bloco "Em Alta no Altar" logo abaixo do destaque | Removido e substituído por **Louvores Recentes** seguido de **Top Mais Ouvidos** (faixa em gradiente laranja forte com números gigantes vazados, sem foguinho) |
| Grades simples "Louvor da Última Semana" e "Clássicos Inesquecíveis" | **Ouça por Cultos** (com fontes únicas por culto) → **1º Estilo mais ouvido** → **Ministros** (círculos grandes) → **2º Estilo mais ouvido** → **Mix do Pr. Vinícius Diniz** (3 linhas) |
| Capas repetindo entre seções | **Louvores Recentes** e **Top Mais Ouvidos** não se repetem nas seções de estilo |
| Gradiente cortando lateral dos carrosséis / toque travando | **Sem gradientes laterais**, rolagem 100% fluida no celular, clique e arraste com mouse no PC e **todos os carrosséis começando na esquerda** |
| Logo gigante enquanto carrega capa | Logo centralizada **50% menor** enquanto carrega ou falta imagem (logo principal do topo mantida normal) |
| Popup inicial pedindo nome + cantores | Popup inicial pede **apenas o nome**; cantores ficam em **Conta → Configurações** (popup) |
