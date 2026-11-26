
const express = require("express");
const app = express();
const http = require("http").createServer(app);
const { Server } = require("socket.io");
const path = require("path");

const io = new Server(http, {
  maxHttpBufferSize: 10e6
});

app.use(express.static(path.join(__dirname, "public")));

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

const usuarios = new Map();
const historicoGrupo = [];

function atualizarUsuarios() {
  io.emit("lista usuarios", Array.from(usuarios.values()));
}

io.on("connection", (socket) => {
  console.log("Usuário conectado:", socket.id);

  // ENTRAR NO CHAT
  socket.on("entrar", (dados) => {
    if (!dados || !dados.userId || !dados.nome) return;

    const usuario = {
      userId: String(dados.userId),
      nome: String(dados.nome),
      avatar: dados.avatar || ""
    };

    socket.usuario = usuario;

    usuarios.set(socket.id, {
      ...usuario,
      socketId: socket.id
    });

    if (dados.modo === "grupo") {
      socket.join("grupo");
      socket.emit("historico grupo", historicoGrupo);
    }

    atualizarUsuarios();

    console.log(usuario.nome + " entrou no chat.");
  });

  // RECEBER E DISTRIBUIR MENSAGENS DO GRUPO
  socket.on("mensagem grupo", (dados) => {
    if (!socket.usuario || !dados) return;

    const texto = String(dados.texto || "");
    const imagem = dados.imagem || null;

    if (!texto.trim() && !imagem) return;

    const mensagem = {
      deId: socket.usuario.userId,
      nome: socket.usuario.nome,
      avatar: socket.usuario.avatar,
      texto,
      imagem,
      hora: dados.hora || new Date().toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit"
      })
    };

    historicoGrupo.push(mensagem);

    if (historicoGrupo.length > 100) {
      historicoGrupo.shift();
    }

    io.to("grupo").emit("mensagem grupo", mensagem);
  });

  // MENSAGENS PRIVADAS
  socket.on("mensagem privada", (dados) => {
    if (!socket.usuario || !dados || !dados.paraId) return;

    const mensagem = {
      ...dados,
      deId: socket.usuario.userId,
      nome: socket.usuario.nome,
      avatar: socket.usuario.avatar
    };

    const destinatario = Array.from(usuarios.values()).find(
      (usuario) => usuario.userId === String(dados.paraId)
    );

    if (!destinatario) return;

    io.to(destinatario.socketId).emit("mensagem privada", mensagem);

    io.to(destinatario.socketId).emit("notificacao privada", {
      deId: socket.usuario.userId
    });
  });

  // DESCONECTAR
  socket.on("disconnect", () => {
    if (socket.usuario) {
      usuarios.delete(socket.id);
      atualizarUsuarios();

      console.log(socket.usuario.nome + " saiu do chat.");
    }
  });
});

// INICIAR SERVIDOR
const PORTA = 3000;

http.listen(PORTA, () => {
  console.log("Servidor rodando em http://" + PORTA);
});
