# EasyRack

Planeje a montagem de racks de 19″, identifique portas e siga o caminho de cada cabo entre equipamentos, salas e racks. O editor físico e a topologia usam os mesmos dados.

[Instalação](#docker-compose) · [Recursos](#recursos) · [Administração](#administração) · [Dokploy](#vps-com-dokploy) · [Manual](docs/manual.md)

![Editor físico do EasyRack com a biblioteca, um rack de 16U e as propriedades de ocupação e cabeamento](docs/images/rack.png)

## Docker Compose

Use Git, OpenSSL e Docker com o plugin Compose v2. Os comandos abaixo funcionam em Bash e Zsh, no Linux, macOS ou WSL.

### 1. Baixe o projeto

```bash
git clone https://github.com/Thiago-Nascimento-2000/EasyRack.git
cd EasyRack
```

### 2. Gere as senhas uma única vez

```bash
umask 077
if [ ! -e .env ]; then
  printf 'DB_PASSWORD=%s\nADMIN_PASSWORD=%s\n' "$(openssl rand -hex 32)" "$(openssl rand -hex 20)" > .env
fi
```

Guarde o arquivo `.env` em local privado. O banco usa `DB_PASSWORD`. A aplicação usa `ADMIN_PASSWORD` apenas para criar a primeira conta em um banco vazio.

### 3. Inicie a aplicação e o PostgreSQL

```bash
docker compose -f compose.yaml -f compose.local.yaml up -d --build
docker compose -f compose.yaml -f compose.local.yaml ps
```

Quando os dois serviços estiverem saudáveis, abra [o editor](http://127.0.0.1:4173) ou [o painel administrativo](http://127.0.0.1:4173/admin). Entre com **admin** e o valor de `ADMIN_PASSWORD` do seu arquivo `.env`. Altere a senha em **Minha conta**.

O arquivo local publica a porta apenas em `127.0.0.1`. Se a porta estiver em uso, defina `EASYRACK_PORT=4174` no `.env`, repita o comando de inicialização e abra a nova porta. O PostgreSQL fica na rede privada. Os dados permanecem no volume `rackline_db` do projeto Compose.

<details>
<summary>Logs, atualização, backup e parada</summary>

Execute na raiz do projeto. O backup inclui contas, sessões e documentação. Mantenha-o fora do Git.

```bash
# Acompanhar os logs. Use Ctrl+C para voltar ao terminal.
docker compose -f compose.yaml -f compose.local.yaml logs -f app db

# Criar backup do PostgreSQL
umask 077
docker compose -f compose.yaml -f compose.local.yaml exec -T db pg_dump -U rackline -Fc rackline > "easyrack-$(date +%Y%m%d-%H%M%S).dump"

# Atualizar
git pull --ff-only
docker compose -f compose.yaml -f compose.local.yaml up -d --build

# Parar sem remover os volumes
docker compose -f compose.yaml -f compose.local.yaml down
```

Evite `down -v` se precisar preservar o banco. Alterar as senhas no arquivo após a instalação não redefine as contas já criadas.

</details>

## Recursos

| Área | O que você pode fazer |
| --- | --- |
| Racks | Posicionar livremente racks de 1 a 100U no mesmo ambiente, alternar frente e traseira e mover equipamentos entre racks. |
| Equipamentos | Usar switches, patch panels, UniFi, modems, DVRs, servidores e nobreaks ou desenhar painéis com marca, LEDs, conectores e antenas. |
| Cabeamento | Arrastar entre portas compatíveis, trocar de face pela guia lateral, ajustar curvas, agrupar cabos e definir cor, espessura e metragem. |
| Portas RJ45 | Registrar etiqueta, IP, MAC, VLAN, velocidade, PoE, localização e estado. Imprimir QR Codes e rastrear o caminho pelo patch panel. |
| Topologia | Organizar os racks do ambiente, acompanhar as ligações entre eles, posicionar 15 tipos de nó e agrupar VMs e LXC dentro do Proxmox. |
| Anotações | Criar cartões coloridos por rack ou equipamento, arrastar na topologia e pesquisar o texto. |
| Inventário | Pesquisar por nome, endereço ou etiqueta, registrar manutenções e consultar o histórico de alterações. |
| Exportação | Gerar PDF, SVG e PNG do diagrama, Excel do inventário e JSON para transferir o projeto entre instalações. |

A demonstração inclui 14 equipamentos e 25 conexões **ilustrativas**. Confira as pontas no local antes de usar o diagrama em manutenção.

### Como organizar os racks e os cabos

- Clique em **Novo rack**, mantenha o **Ambiente** selecionado e clique em **Criar rack**. A visão física mostra os racks da sala lado a lado. Clique no título de um rack para selecioná-lo. O contorno azul indica onde os cliques na biblioteca vão instalar os equipamentos.
- Em **Físico**, com dois ou mais racks visíveis, use **Selecionar (V)** e arraste o título, a lateral ou um espaço livre do rack. Sobre uma peça, segure **Alt** ou **Option (⌥)** ao arrastar para mover o rack inteiro. Frente e traseira compartilham a mesma posição. **Organizar** volta a distribuir os racks lado a lado e **0** ajusta a tela sem mover os racks.
- Arraste uma peça de um rack para outro ou ligue duas portas compatíveis diretamente no desenho. Use **Isolar rack** para trabalhar em um só gabinete e **Ver ambiente** para voltar.
- Em **Topologia**, arraste o título de um rack para mover o grupo inteiro. Os cabos acompanham as portas e a posição fica salva no projeto. **Organizar** distribui os racks da sala em uma grade.
- Clique no nome do rack no topo para pesquisar, editar a identificação ou trocar de ambiente. A etiqueta pode indicar o setor ou o local, como *Financeiro · 2º andar*.
- Com **Selecionar (V)**, arraste um equipamento até a lixeira para excluí-lo. Quando há vários racks na tela, soltar uma peça fixa entre eles cancela o movimento. Na visão de um só rack, soltar fora também remove peças fixas. **Esc** cancela e **Ctrl/⌘ + Z** restaura o equipamento e suas conexões.
- Para trocar de porta, arraste a ponta conectada até outra porta livre e compatível. O verde indica um destino válido. O vermelho mantém a ligação original. A etiqueta, a cor e as curvas permanecem no mesmo cabo.
- Para ligar frente e traseira, solte a ponta na **Guia lateral**. O rack vira automaticamente. Clique na porta livre de destino ou arraste da guia até ela.
- Puxe qualquer trecho de cabo. Arraste os pontos criados ou mova todos com **Shift + arrastar**. Dê dois cliques no cabo para deixá-lo reto ou em um ponto para remover só aquele ponto. As pontas continuam conectadas e cada face, rack e topologia guarda o próprio traçado.

<details>
<summary>Ver a lista de racks e o ajuste livre dos cabos</summary>

![Dois racks na mesma sala ligados por um cabo entre o switch e o patch panel](docs/images/ambiente.png)

![Racks identificados por setor e andar](docs/images/racks.png)

![Troca da ponta de um cabo para uma porta livre](docs/images/troca-porta.png)

![Pontos de ajuste da curva em um rack etiquetado](docs/images/curvas.png)

</details>

### Computadores e telefones fora do rack

Em **Computadores e telefonia**, clique no aparelho para posicioná-lo ao lado do rack. Para mover uma peça existente, arraste-a para a área livre ou use **Colocar fora do rack** nas propriedades. O aparelho continua associado ao rack e aparece no inventário com 0U. Para trazê-lo de volta, arraste-o para uma posição livre ou use **Instalar no rack**. Para excluí-lo, use a lixeira.

- **Computador** tem monitor, gabinete e portas LAN, HDMI e USB. **Mini PC** é o modelo compacto.
- **Telefone IP** tem duas portas RJ45. Ligue o switch à LAN do telefone e a porta PC à LAN do computador.
- **Telefone fixo** usa RJ11. Conecte-o à **Tomada telefônica** ou à porta TEL de um novo Modem Claro.
- Preencha **Ramal** nas propriedades do telefone para encontrar o aparelho pela pesquisa global e incluir o número no Excel.

![Computador, telefone IP e telefone fixo ao lado do rack com as respectivas conexões](docs/images/telefonia.png)

### Como conectar dois racks

1. Clique em **Novo rack** e monte o segundo gabinete com seus equipamentos.
2. Volte à origem e clique em uma porta livre. Preencha a etiqueta e escolha **Rack de destino**, **Equipamento de destino** e **Porta de destino**.
3. Clique em **Conectar racks**. Use a seta na borda ou o painel de propriedades para seguir o cabo até a outra ponta.

![Conexão entre dois racks com etiqueta, origem e destino](docs/images/interrack.png)

<details>
<summary>Ver o editor de painéis e a passagem pela guia lateral</summary>

![Editor de equipamento com marca, antenas, LEDs e portas](docs/images/editor-painel.png)

![Nobreaks compactos Intelbras, SMS e genérico lado a lado](docs/images/nobreaks.png)

![Guia lateral destacada na traseira para concluir uma ligação](docs/images/guia-lateral.png)

</details>

<details>
<summary>Ver a topologia, as anotações e as máquinas virtuais</summary>

![Proxmox, VMware e uma VM com anotação na topologia](docs/images/proxmox.png)

![Topologia de dois racks do mesmo ambiente com uma ligação entre eles](docs/images/topologia-ambiente.png)

![Topologia sincronizada com as ligações do rack](docs/images/logic.png)

![VM associada a um host KVM sem ocupar espaço físico](docs/images/vm.png)

</details>

## Administração

Acesse **Administração** no editor ou abra `/admin`. Crie contas, edite nomes e perfis, redefina senhas, bloqueie ou reative usuários e consulte o último acesso. Cada pessoa pode alterar o próprio usuário e a senha informando a senha atual.

| Perfil | Consultar e exportar | Editar racks | Administrar usuários |
| --- | :---: | :---: | :---: |
| Leitor | Sim | — | — |
| Editor | Sim | Sim | — |
| Administrador | Sim | Sim | Sim |

**Cada instalação compartilha todos os racks entre as contas.** Empresas e unidades são campos de organização. Use instalações distintas quando for necessário separar os dados de clientes.

![Painel administrativo com contas de demonstração e filtros de acesso](docs/images/admin.png)

## VPS com Dokploy

1. Crie um projeto e um serviço **Docker Compose**. Use este repositório, branch `main`, arquivo `./compose.yaml`.
2. Gere duas senhas distintas com `openssl rand -hex 32`. Cadastre `DB_PASSWORD` e `ADMIN_PASSWORD` nas variáveis do serviço.
3. Configure o domínio HTTPS para o serviço **app** na porta interna **4173**. Preserve o cabeçalho Host. Use apenas o Compose principal, que exige cookies seguros.
4. Faça o deploy. Confirme os dois serviços saudáveis e a resposta de `/health`. Entre pelo domínio e defina um backup periódico do PostgreSQL.

O primeiro acesso na VPS cria uma nova demonstração. Para transferir uma instalação local, exporte o JSON e restaure na VPS. Essa operação substitui os racks do destino. As contas e o histórico de alterações permanecem no banco de cada instalação.

## Desenvolvimento e contribuições

O projeto usa React, TypeScript, SVG e Node.js 24. A instalação sem Docker usa SQLite por padrão. Veja o [manual de operação e desenvolvimento](docs/manual.md) para executar os testes e entender a estrutura do código.

Relate problemas pelo [GitHub Issues](https://github.com/Thiago-Nascimento-2000/EasyRack/issues) com dados fictícios. Remova IPs reais, credenciais e imagens de redes privadas antes de enviar exemplos.

Distribuído sob a [licença MIT](LICENSE). [Inter](public/inter-license.txt) e [Lucide](public/lucide-license.txt) mantêm suas licenças próprias.
