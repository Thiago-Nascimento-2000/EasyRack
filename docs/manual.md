# EasyRack

Editor de infraestrutura física e lógica. Esta entrega contém um espaço de trabalho compartilhado por instalação, com múltiplos racks e locais. A demonstração foi desenhada em SVG com base na fotografia enviada. A altura de 16U, os modelos sem identificação, as medidas e as 25 conexões são estimativas. Confira os dados em campo antes de usá-los em uma intervenção.

## Abrir a instalação local

No Mac preparado, abra **Iniciar.command** ou use http://127.0.0.1:4173 se o servidor estiver em execução. A conta inicial é `admin`. A senha local está em `data/acesso.txt`. Troque-a no menu da conta e guarde a nova senha. O arquivo inicial não acompanha o pacote de código e não é atualizado após a troca.

O servidor local usa SQLite em `data/rackline.sqlite`. Não inclua o diretório `data`, fotos, credenciais ou cópias da rede no repositório público. Para uso simultâneo, salve as alterações antes de mudar de navegador. Em caso de conflito de revisões, exporte uma cópia em JSON e recarregue para comparar os estados.

## Vários racks no mesmo ambiente

1. Clique em **Novo rack**, informe o nome e a altura, mantenha o **Ambiente** atual e escolha **Criar rack**. Para adicionar um rack em outra sala, abra **Racks e ambientes** e clique no **+** ao lado da sala desejada.
2. Na visão física, clique no título de um rack para selecioná-lo. O contorno azul identifica o rack ativo. O painel de propriedades, os cliques na biblioteca e a topologia acompanham essa seleção.
3. Arraste equipamentos da biblioteca ou de outro rack até uma posição livre. As conexões e as VMs acompanham o equipamento. Para ligar os racks, arraste de uma porta livre até outra compatível.
4. Use **Isolar rack** para ampliar só o selecionado e **Ver ambiente** para mostrar todos novamente. A exportação em PDF, PNG e SVG acompanha a visualização escolhida.

## Operação

**Computadores e telefonia** reúne o computador com monitor, o Mini PC, o telefone fixo e o telefone IP. Clique para adicionar fora do rack ou arraste para a posição desejada. Na área externa, as portas aparecem abaixo do aparelho nas duas vistas. Para mover um computador antigo, selecione-o e clique em **Colocar fora do rack**. Os cabos, VMs e etiquetas permanecem vinculados. A estação continua associada ao rack e não ocupa unidades. Excluir o rack também exclui suas estações.

Ligue o switch à porta LAN do telefone IP e o computador à porta PC. Para o telefone fixo, use uma tomada telefônica RJ11, a saída TEL de um novo Modem Claro ou uma porta personalizada RJ11. O tipo antigo Telefone continua compatível com RJ11. O campo **Ramal** aceita zeros iniciais, permite pesquisa e integra o Excel.

1. Clique em **Novo rack** no cabeçalho. Informe um nome e, se quiser, uma etiqueta como “Financeiro · 2º andar”. Use os atalhos de setor e sala para preencher essa etiqueta. Para alternar entre racks, clique no nome atual e pesquise por nome, etiqueta ou local. O lápis permite editar um rack existente. A etiqueta pode ser impressa com QR Code no painel de propriedades. Use **Ambientes** para cadastrar empresa, unidade, setor e sala. Em **Racks**, crie o gabinete com uma altura de 1 a 100U. O espaço de 19 polegadas usa 540 unidades de desenho. A numeração cresce da base para o topo.
2. Arraste uma peça para uma posição livre ou clique nela para encaixar no primeiro espaço disponível. No celular, toque no modelo e ajuste U e X no painel. O botão **+** da biblioteca cria um modelo personalizado. Configure largura, altura e cor antes de posicionar as portas. Selecione cada porta e clique na prévia para movê-la. Para remover uma peça, use **Selecionar (V)** e arraste o corpo do equipamento até a lixeira. Com vários racks na tela, soltar um equipamento fixo entre eles cancela o movimento. Com um só rack na tela, soltar fora também remove equipamentos fixos. Confirme se houver cabos ligados. Esc cancela o arraste e Ctrl/⌘ + Z restaura a peça e os cabos.
3. Clique em uma porta para definir etiqueta, IP, MAC, VLAN, velocidade, PoE, localização e observações. Pressione Enter ou saia do campo para salvar. O ícone de etiqueta mostra as identificações no desenho. O painel permite imprimir um QR Code da porta. Use o domínio final da instalação ao imprimir para outras pessoas. Endereços locais como 127.0.0.1 funcionam apenas na máquina que hospeda o servidor.
4. Para ligar dispositivos, arraste entre portas livres do mesmo tipo. Para trocar de porta, arraste a ponta conectada até outra porta livre e compatível. O verde indica um destino válido. O vermelho mantém a ligação original. A etiqueta, a cor e as curvas permanecem no mesmo cabo. Também é possível usar a ferramenta de cabo e clicar nas duas pontas. Para um rack fora da tela, abra a porta de origem, selecione **Rack de destino**, **Equipamento de destino** e **Porta de destino**, depois **Conectar racks**. A seta lateral abre a outra ponta. O painel permite navegar pelas duas extremidades.
5. Clique no cabo para alterar classificação, cor, espessura, etiqueta e comprimento. Digite o mesmo nome de feixe para agrupar cabos. Com **Selecionar (V)**, puxe um trecho do cabo para criar uma curva livre. Arraste os pontos individualmente ou use Shift + arrastar para movê-los juntos mantendo as pontas ligadas. Dê dois cliques em um ponto para apagá-lo. **Traçado livre** começa com uma linha reta. **Limpar curvas** preserva o modo livre. **Rota automática** volta ao cálculo de trajeto e, na vista física, limpa o feixe e as guias desse rack. Os ajustes livres são independentes por rack, face e topologia.
6. O patch panel e a tomada ligam os pares correspondentes de frente e trás. Para rastrear além de um switch, informe a porta de uplink nele. A seleção percorre os pares e sobe pelo uplink cadastrado. O sistema não infere a tabela de encaminhamento de um switch. A guia lateral indica a transição entre faces. Use **Traseira** para acessar as tomadas do UCG Ultra, do AP, dos modems e do DVR.
7. Abra **Virtualização e KVM** para inserir um host KVM ou um switch KVM. Em um host, computador, servidor ou NAS, clique em **Cadastrar VM**. A VM tem de uma a oito interfaces, usa 0U e aparece na topologia. As ligações virtuais são tracejadas. Um switch KVM possui uma porta de rede e quatro pares HDMI e USB. A aplicação documenta esses vínculos, sem executar comandos no hipervisor.
8. Abra **Inventário** para selecionar o equipamento e registrar manutenção. A chave inglesa no rodapé da biblioteca mostra todos os registros. A pesquisa global encontra nomes, endereços e etiquetas. Para validar uma ligação da demonstração, confirme as duas pontas e desmarque **Ilustrativa**.
9. **Exportar** gera o diagrama atual completo em SVG, PNG ou PDF. O PDF usa uma imagem de alta resolução. O Excel contém equipamentos, portas, cabos e manutenções de todos os racks. A cópia JSON restaura o projeto inteiro, incluindo modelos e rotas. As contas e o histórico de revisões ficam no banco e exigem um backup próprio.
10. O menu da conta permite mudar a senha, consultar atalhos e, para administradores, gerenciar usuários. Um leitor pode consultar e exportar dados. Um editor pode alterar o projeto inteiro. Um administrador também pode substituir senhas e perfis. A instalação compartilha os mesmos dados entre as contas e não isola empresas por usuário.

Use **V** para selecionar, **H** para deslocar, **C** para conectar, **0** para ajustar o zoom, **Esc** para cancelar, **Ctrl/⌘ K** para buscar e **Ctrl/⌘ Z** ou **Ctrl/⌘ Shift Z** para desfazer ou refazer. O histórico da sessão guarda até 60 etapas de edição. O banco mantém os últimos 1.000 registros de alterações.

## Instalação a partir do código

Use Node.js 24 e pnpm 11. No primeiro início, defina uma senha de administrador entre 12 e 160 caracteres. O exemplo abaixo gera uma senha privada para o ambiente local.

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm check
pnpm build
pnpm test
umask 077
mkdir -p data
test -s data/acesso.txt || openssl rand -hex 20 > data/acesso.txt
ADMIN_PASSWORD="$(cat data/acesso.txt)" pnpm start
```

Na segunda execução basta `pnpm start`. A variável ADMIN_PASSWORD só cria a conta inicial em um banco vazio. A criação da conta não redefine senhas existentes. O servidor escuta em 127.0.0.1 por padrão. As variáveis HOST, PORT, DATA_DIR, DATABASE_URL e SECURE_COOKIE controlam a instalação.

## VPS e Dokploy

1. Use um projeto próprio para o EasyRack. Adicione um serviço Docker Compose com este diretório como contexto e `./compose.yaml` como arquivo.
2. Gere dois valores independentes com `openssl rand -hex 32`. Configure DB_PASSWORD e ADMIN_PASSWORD nas variáveis do serviço. A senha do banco entra em uma URL, por isso use hexadecimal. Mantenha os segredos fora do Git.
3. Configure o domínio HTTPS para o serviço **app**, porta interna **4173**. O proxy deve preservar o cabeçalho Host. O cookie de produção exige HTTPS. O Compose mantém o PostgreSQL na rede privada e no volume rackline_db. Não publique a porta do banco.
4. Faça o deploy, confira o estado dos serviços, a resposta de `/health` e a autenticação. Defina uma rotina de backup do PostgreSQL e teste a restauração antes de cadastrar dados reais. O primeiro início cria uma demonstração. Para levar o projeto local à VPS, exporte e restaure o JSON. Verifique o destino antes de substituir os dados.

## Estrutura e validação

- `src/model.ts` reúne os modelos Zod, regras de montagem, portas, pares e rastreamento compartilhados com o servidor.
- `src/hardware.tsx` e `src/drawing.tsx` renderizam peças e diagramas SVG. As duas vistas leem os mesmos registros.
- `src/main.tsx`, `src/inspector.tsx`, `src/dialogs.tsx` e `src/ui.tsx` implementam os controles React, as edições, os comandos e a fila de salvamento.
- `src/output.ts` escreve Excel, PNG, SVG e PDF e gera QR Codes.
- `server/app.mjs` controla as rotas HTTP, sessões e autorização. `server/store.mjs` persiste o documento com revisão otimista em SQLite ou PostgreSQL. As credenciais usam scrypt e o servidor guarda apenas o resumo do token de sessão.
- `pnpm test` executa os testes de domínio e API em armazenamento temporário. Para o teste de navegador use Playwright com Chromium instalado em um ambiente de desenvolvimento e execute `node tests/browser.mjs`. CHROMIUM pode indicar o executável e SCREEN um diretório já existente para as capturas. O teste sobe seu próprio servidor e remove o banco temporário ao terminar.

A versão local foi verificada com SQLite e Chromium. O arquivo Compose foi validado com `docker compose config`. O deploy com PostgreSQL foi verificado no Dokploy. As ilustrações são esquemáticas e não substituem medidas de fabricação, profundidade, folgas, carga elétrica ou raio de curvatura especificado pelo fabricante.

Ícones da biblioteca Lucide e fonte Inter estão incluídos com as licenças em `public`.
