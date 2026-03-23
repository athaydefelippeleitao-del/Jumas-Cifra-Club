import express from "express";
import { createServer as createViteServer } from "vite";
import { createClient } from "@supabase/supabase-js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import cookieParser from "cookie-parser";
import dotenv from "dotenv";

dotenv.config();

const JWT_SECRET = process.env.JWT_SECRET || "super-secret-key-for-dev";
const supabaseUrl = process.env.SUPABASE_URL || "";
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || "";

if (!supabaseUrl || !supabaseAnonKey) {
  console.error("ERRO: SUPABASE_URL ou SUPABASE_ANON_KEY não configurados no .env");
}

const supabase = createClient(supabaseUrl, supabaseAnonKey);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '100mb' }));
  app.use(express.urlencoded({ limit: '100mb', extended: true }));
  app.use(cookieParser());

  // Global middleware to track activity
  app.use(async (req, res, next) => {
    const token = req.cookies.token;
    if (token) {
      try {
        const decoded = jwt.verify(token, JWT_SECRET) as any;
        await supabase.from("users")
          .update({ last_active: new Date().toISOString() })
          .eq("id", decoded.id);
      } catch (e) {
        // Ignore invalid tokens
      }
    }
    next();
  });

  // API routes
  app.post("/api/auth/register", async (req, res) => {
    const { username, email, password, name, adminCode } = req.body;
    
    if (!username || !password || !name) {
      return res.status(400).json({ error: "Todos os campos são obrigatórios" });
    }

    try {
      const hashedPassword = bcrypt.hashSync(password, 10);
      
      const { count } = await supabase.from("users").select("*", { count: 'exact', head: true });
      let role = count === 0 ? 'admin' : 'user';
      
      if (adminCode === (process.env.ADMIN_REGISTRATION_CODE || "JUMAS_ADMIN")) {
        role = 'admin';
      }

      const { data: newUser, error } = await supabase.from("users").insert([
        { username, email, password: hashedPassword, name, role }
      ]).select().single();

      if (error) throw error;
      
      const token = jwt.sign({ id: newUser.id, username, email, name, role }, JWT_SECRET, { expiresIn: "7d" });
      
      res.cookie("token", token, {
        httpOnly: true,
        secure: true,
        sameSite: "none",
        maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
      });
      
      res.json({ user: { id: newUser.id, username, email, name, role } });
    } catch (error: any) {
      if (error.code === "23505") { // Unique constraint violation in Postgres
        if (error.message.includes("email")) {
          return res.status(400).json({ error: "E-mail já cadastrado" });
        }
        return res.status(400).json({ error: "Nome de usuário já cadastrado" });
      }
      res.status(500).json({ error: "Erro interno do servidor" });
    }
  });

  app.post("/api/auth/login", async (req, res) => {
    const { username, password } = req.body;
    
    if (!username || !password) {
      return res.status(400).json({ error: "Usuário e senha são obrigatórios" });
    }

    try {
      const { data: user, error } = await supabase.from("users")
        .select("*")
        .eq("username", username)
        .single();

      if (error || !user || !bcrypt.compareSync(password, user.password)) {
        return res.status(401).json({ error: "Credenciais inválidas" });
      }

      const token = jwt.sign({ id: user.id, username: user.username, name: user.name, role: user.role }, JWT_SECRET, { expiresIn: "7d" });
      
      res.cookie("token", token, {
        httpOnly: true,
        secure: true,
        sameSite: "none",
        maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
      });
      
      res.json({ user: { id: user.id, username: user.username, name: user.name, role: user.role } });
    } catch (error) {
      res.status(500).json({ error: "Erro interno do servidor" });
    }
  });

  app.post("/api/auth/logout", (req, res) => {
    res.clearCookie("token");
    res.json({ success: true });
  });

  app.get("/api/auth/me", async (req, res) => {
    const token = req.cookies.token;
    
    if (!token) {
      return res.status(401).json({ error: "Não autenticado" });
    }

    try {
      const decoded = jwt.verify(token, JWT_SECRET) as any;
      const { data: user, error } = await supabase.from("users")
        .select("id, username, email, name, role, city, age, photoUrl:photo_url, country, roleInJumas:role_in_jumas")
        .eq("id", decoded.id)
        .single();
      
      if (error || !user) {
        res.clearCookie("token");
        return res.status(401).json({ error: "Usuário não encontrado" });
      }
      
      res.json({ user });
    } catch (error) {
      res.clearCookie("token");
      res.status(401).json({ error: "Token inválido ou expirado" });
    }
  });

  // Admin middleware
  const isAdmin = async (req: any, res: any, next: any) => {
    const token = req.cookies.token;
    if (!token) return res.status(401).json({ error: "Não autenticado" });
    
    try {
      const decoded = jwt.verify(token, JWT_SECRET) as any;
      const { data: user } = await supabase.from("users")
        .select("role, username")
        .eq("id", decoded.id)
        .single();

      if (!user || user.role !== 'admin') {
        return res.status(403).json({ error: "Acesso negado" });
      }
      req.user = decoded;
      next();
    } catch (error) {
      res.status(401).json({ error: "Token inválido" });
    }
  };

  // User management routes
  app.get("/api/users", isAdmin, async (req, res) => {
    try {
      const { data: users, error } = await supabase.from("users")
        .select("id, username, email, name, role, last_active, city, age, photoUrl:photo_url, country, roleInJumas:role_in_jumas");
      
      if (error) throw error;
      res.json({ users: users || [] });
    } catch (error) {
      console.error("Erro ao buscar usuários:", error);
      res.status(500).json({ error: "Erro ao buscar usuários" });
    }
  });

  app.patch("/api/users/:id", isAdmin, async (req, res) => {
    const { id } = req.params;
    const updateData = { ...req.body };
    if (updateData.photoUrl !== undefined) {
      updateData.photo_url = updateData.photoUrl;
      delete updateData.photoUrl;
    }
    try {
      const { error } = await supabase.from("users").update(updateData).eq("id", id);
      if (error) throw error;
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: "Erro ao atualizar usuário" });
    }
  });

  app.delete("/api/users/:id", isAdmin, async (req: any, res) => {
    const { id } = req.params;
    const adminId = req.user.id;

    if (Number(id) === adminId) {
      return res.status(400).json({ error: "Você não pode excluir sua própria conta" });
    }

    try {
      const { error } = await supabase.from("users").delete().eq("id", id);
      if (error) throw error;
      res.json({ success: true });
    } catch (error) {
      console.error("Erro ao excluir usuário:", error);
      res.status(500).json({ error: "Erro ao excluir usuário" });
    }
  });

  // Artist management routes
  app.get("/api/artists", async (req, res) => {
    try {
      const { data: artists } = await supabase.from("artists").select("*");
      const transformedArtists = (artists || []).map(a => ({
        ...a,
        id: a.id.toString(),
        photoUrl: a.photourl
      }));
      res.json({ artists: transformedArtists });
    } catch (error) {
      res.status(500).json({ error: "Erro ao buscar artistas" });
    }
  });

  app.post("/api/artists", isAdmin, async (req, res) => {
    try {
      const artistData = { ...req.body };
      if (artistData.photoUrl !== undefined) {
        artistData.photourl = artistData.photoUrl;
        delete artistData.photoUrl;
      }
      const { data: artist, error } = await supabase.from("artists").insert([artistData]).select().single();
      if (error) throw error;
      res.json({ artist: { ...artist, id: artist.id.toString(), photoUrl: artist.photourl } });
    } catch (error) {
      res.status(500).json({ error: "Erro ao criar artista" });
    }
  });

  app.put("/api/artists/:id", isAdmin, async (req, res) => {
    try {
      const updateData = { ...req.body };
      if (updateData.photoUrl !== undefined) {
        updateData.photourl = updateData.photoUrl;
        delete updateData.photoUrl;
      }
      const { error } = await supabase.from("artists").update(updateData).eq("id", req.params.id);
      if (error) throw error;
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Erro ao atualizar artista" });
    }
  });

  app.delete("/api/artists/:id", isAdmin, async (req, res) => {
    try {
      await supabase.from("songs").update({ artistId: null }).eq("artistId", req.params.id);
      const { error } = await supabase.from("artists").delete().eq("id", req.params.id);
      if (error) throw error;
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Erro ao excluir artista" });
    }
  });

  // Songbook management routes
  app.get("/api/songbooks", async (req, res) => {
    try {
      const { data: songbooks } = await supabase.from("songbooks").select("*");
      const transformedSongbooks = (songbooks || []).map(sb => ({
        ...sb,
        id: sb.id.toString(),
        pdfUrl: sb.pdfurl
      }));
      res.json({ songbooks: transformedSongbooks });
    } catch (error) {
      res.status(500).json({ error: "Erro ao buscar cancioneiros" });
    }
  });

  app.post("/api/songbooks", isAdmin, async (req, res) => {
    try {
      const songbookData = { ...req.body };
      delete songbookData.id; // Let Supabase generate the ID to avoid overflow
      
      if (songbookData.pdfUrl !== undefined) {
        songbookData.pdfurl = songbookData.pdfUrl;
        delete songbookData.pdfUrl;
      }
      
      const { data: songbook, error } = await supabase.from("songbooks").insert([songbookData]).select().single();
      if (error) throw error;
      res.json({ songbook: { ...songbook, id: songbook.id.toString(), pdfUrl: songbook.pdfurl } });
    } catch (error) {
      console.error("Erro ao criar cancioneiro:", error);
      res.status(500).json({ error: "Erro ao criar cancioneiro" });
    }
  });

  app.patch("/api/songbooks/:id", isAdmin, async (req, res) => {
    try {
      const updateData = { ...req.body };
      delete updateData.id;
      
      if (updateData.pdfUrl !== undefined) {
        updateData.pdfurl = updateData.pdfUrl;
        delete updateData.pdfUrl;
      }
      
      const { error } = await supabase.from("songbooks").update(updateData).eq("id", req.params.id);
      if (error) throw error;
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Erro ao atualizar cancioneiro" });
    }
  });

  app.delete("/api/songbooks/:id", isAdmin, async (req, res) => {
    const { id } = req.params;
    try {
      // In Supabase, we don't have built-in local transactions like sqlite3, but we can do sequential deletes
      const { data: songs } = await supabase.from("songs").select("id").eq("songbookId", id);
      const songIds = songs?.map(s => s.id) || [];
      
      if (songIds.length > 0) {
        await supabase.from("user_favorites").delete().in("songId", songIds);
        await supabase.from("playlist_songs").delete().in("songId", songIds);
        await supabase.from("songs").delete().in("id", songIds);
      }
      
      const { error } = await supabase.from("songbooks").delete().eq("id", id);
      if (error) throw error;
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Erro ao excluir cancioneiro" });
    }
  });

  // Song management routes
  app.get("/api/songs", async (req, res) => {
    const token = req.cookies.token;
    let userId: any = null;
    if (token) {
      try {
        const decoded = jwt.verify(token, JWT_SECRET) as any;
        userId = decoded.id;
      } catch (e) {}
    }

    try {
      const { data: songs, error } = await supabase.from("songs")
        .select("*, song_artists(artistId)");
      if (error) throw error;

      let favorites: any[] = [];
      if (userId) {
        const { data: favs } = await supabase.from("user_favorites").select("songId").eq("userId", userId);
        favorites = favs?.map(f => f.songId) || [];
      }

      const transformedSongs = songs.map(song => ({
        ...song,
        isFavorite: favorites.includes(song.id) ? 1 : 0,
        videoUrls: song.videoUrls || [],
        artistIds: song.song_artists?.map((sa: any) => sa.artistId) || (song.artistId ? [song.artistId] : [])
      }));
      
      res.json({ songs: transformedSongs });
    } catch (error) {
      res.status(500).json({ error: "Erro ao buscar músicas" });
    }
  });

  app.post("/api/songs/:id/favorite", async (req, res) => {
    const token = req.cookies.token;
    if (!token) return res.status(401).json({ error: "Não autenticado" });

    try {
      const decoded = jwt.verify(token, JWT_SECRET) as any;
      const userId = decoded.id;
      const songId = parseInt(req.params.id, 10);

      const { data: existing } = await supabase.from("user_favorites")
        .select("*")
        .eq("userId", userId)
        .eq("songId", songId)
        .single();

      if (existing) {
        await supabase.from("user_favorites").delete().eq("userId", userId).eq("songId", songId);
        res.json({ isFavorite: false });
      } else {
        await supabase.from("user_favorites").insert([{ userId, songId }]);
        res.json({ isFavorite: true });
      }
    } catch (error) {
      res.status(500).json({ error: "Erro ao favoritar música" });
    }
  });

  app.post("/api/songs/:id/view", async (req, res) => {
    const { id } = req.params;
    try {
      const { data: song } = await supabase.from("songs").select("view_count").eq("id", id).single();
      const newCount = (song?.view_count || 0) + 1;
      await supabase.from("songs").update({ view_count: newCount }).eq("id", id);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Erro ao registrar visualização" });
    }
  });

  app.post("/api/songs", isAdmin, async (req, res) => {
    try {
      const songData = { ...req.body };
      const artistIds = songData.artistIds || [];
      delete songData.artistIds;
      
      songData.isFavorite = songData.isFavorite ? 1 : 0;
      const { data: song, error } = await supabase.from("songs").insert([songData]).select().single();
      if (error) throw error;

      if (artistIds.length > 0) {
        await supabase.from("song_artists").insert(
          artistIds.map((aid: number) => ({ songId: song.id, artistId: aid }))
        );
      }

      res.json({ 
        song: { 
          ...song, 
          isFavorite: !!song.isFavorite, 
          videoUrls: song.videoUrls || [],
          artistIds: artistIds
        } 
      });
    } catch (error) {
      console.error("Erro ao criar música:", error);
      res.status(500).json({ error: "Erro ao criar música" });
    }
  });

  app.patch("/api/songs/:id", isAdmin, async (req, res) => {
    const { id } = req.params;
    const updates = { ...req.body };
    const artistIds = updates.artistIds;
    delete updates.id;
    delete updates.artistIds;
    
    if (updates.isFavorite !== undefined) updates.isFavorite = updates.isFavorite ? 1 : 0;

    try {
      const { error } = await supabase.from("songs").update(updates).eq("id", id);
      if (error) throw error;

      if (artistIds !== undefined) {
        await supabase.from("song_artists").delete().eq("songId", id);
        if (artistIds.length > 0) {
          await supabase.from("song_artists").insert(
            artistIds.map((aid: number) => ({ songId: parseInt(id, 10), artistId: aid }))
          );
        }
      }

      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Erro ao atualizar música" });
    }
  });

  app.delete("/api/songs/:id", isAdmin, async (req, res) => {
    const { id } = req.params;
    try {
      await supabase.from("user_favorites").delete().eq("songId", id);
      await supabase.from("playlist_songs").delete().eq("songId", id);
      const { error } = await supabase.from("songs").delete().eq("id", id);
      if (error) throw error;
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Erro ao excluir música" });
    }
  });

  // Playlist routes
  app.get("/api/playlists", async (req, res) => {
    const token = req.cookies.token;
    if (!token) return res.status(401).json({ error: "Não autenticado" });

    try {
      const decoded = jwt.verify(token, JWT_SECRET) as any;
      const { data: playlists } = await supabase.from("playlists")
        .select("*")
        .eq("userId", decoded.id)
        .order("createdAt", { ascending: false });
      res.json({ playlists });
    } catch (error) {
      res.status(500).json({ error: "Erro ao buscar listas" });
    }
  });

  app.post("/api/playlists", async (req, res) => {
    const token = req.cookies.token;
    if (!token) return res.status(401).json({ error: "Não autenticado" });

    try {
      const decoded = jwt.verify(token, JWT_SECRET) as any;
      const { name, description, date } = req.body;
      const shareId = Math.random().toString(36).substring(2, 15);
      
      const { data: playlist, error } = await supabase.from("playlists").insert([
        { name, description, date, userId: decoded.id, shareId }
      ]).select().single();
      
      if (error) throw error;
      res.json({ playlist });
    } catch (error) {
      res.status(500).json({ error: "Erro ao criar lista" });
    }
  });

  app.post("/api/playlists/create-favorites", async (req, res) => {
    const token = req.cookies.token;
    if (!token) return res.status(401).json({ error: "Não autenticado" });

    try {
      const decoded = jwt.verify(token, JWT_SECRET) as any;
      const shareId = Math.random().toString(36).substring(2, 15);
      
      const { data: playlist, error } = await supabase.from("playlists").insert([
        { name: 'Favoritas', description: 'Minhas músicas favoritas', userId: decoded.id, shareId }
      ]).select().single();
      if (error) throw error;

      const { data: favorites } = await supabase.from("user_favorites").select("songId").eq("userId", decoded.id);
      
      if (favorites && favorites.length > 0) {
        const playlistSongs = favorites.map((fav, index) => ({
          playlistId: playlist.id,
          songId: fav.songId,
          position: index + 1
        }));
        await supabase.from("playlist_songs").insert(playlistSongs);
      }
      
      res.json({ playlist });
    } catch (error) {
      res.status(500).json({ error: "Erro ao criar lista de favoritas" });
    }
  });

  app.get("/api/playlists/:id", async (req, res) => {
    const { id } = req.params;
    try {
      const { data: playlist } = await supabase.from("playlists")
        .select("*")
        .or(`id.eq.${isNaN(Number(id)) ? -1 : id},shareId.eq.${id}`)
        .single();

      if (!playlist) return res.status(404).json({ error: "Lista não encontrada" });
      
      const { data: songLinks } = await supabase.from("playlist_songs")
        .select("songId, position")
        .eq("playlistId", playlist.id)
        .order("position", { ascending: true });
      
      const songIds = songLinks?.map(sl => sl.songId) || [];
      const { data: songs } = await supabase.from("songs").select("*").in("id", songIds);
      
      const orderedSongs = songLinks?.map(sl => {
        const song = songs?.find(s => s.id === sl.songId);
        return { ...song, position: sl.position };
      }) || [];
      
      res.json({ playlist, songs: orderedSongs });
    } catch (error) {
      res.status(500).json({ error: "Erro ao buscar lista" });
    }
  });

  app.delete("/api/playlists/:id", async (req, res) => {
    const token = req.cookies.token;
    if (!token) return res.status(401).json({ error: "Não autenticado" });

    try {
      const decoded = jwt.verify(token, JWT_SECRET) as any;
      const { error } = await supabase.from("playlists").delete().eq("id", req.params.id).eq("userId", decoded.id);
      if (error) throw error;
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Erro ao excluir lista" });
    }
  });

  app.post("/api/playlists/:id/songs", async (req, res) => {
    const token = req.cookies.token;
    if (!token) return res.status(401).json({ error: "Não autenticado" });

    try {
      const decoded = jwt.verify(token, JWT_SECRET) as any;
      const { id } = req.params;
      const { songId } = req.body;
      
      const { data: playlist } = await supabase.from("playlists").select("id").eq("id", id).eq("userId", decoded.id).single();
      if (!playlist) return res.status(403).json({ error: "Acesso negado" });
      
      const { data: lastSong } = await supabase.from("playlist_songs")
        .select("position")
        .eq("playlistId", id)
        .order("position", { ascending: false })
        .limit(1)
        .single();
      
      const position = (lastSong?.position || 0) + 1;
      
      const { error } = await supabase.from("playlist_songs").insert([{ playlistId: id, songId, position }]);
      if (error) {
        if (error.code === '23505') return res.status(400).json({ error: "Música já está na lista" });
        throw error;
      }
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Erro ao adicionar música à lista" });
    }
  });

  app.delete("/api/playlists/:id/songs/:songId", async (req, res) => {
    const token = req.cookies.token;
    if (!token) return res.status(401).json({ error: "Não autenticado" });

    try {
      const decoded = jwt.verify(token, JWT_SECRET) as any;
      const { data: playlist } = await supabase.from("playlists").select("id").eq("id", req.params.id).eq("userId", decoded.id).single();
      if (!playlist) return res.status(403).json({ error: "Acesso negado" });
      
      await supabase.from("playlist_songs").delete().eq("playlistId", req.params.id).eq("songId", req.params.songId);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Erro ao remover música da lista" });
    }
  });

  app.put("/api/playlists/:id/songs/reorder", async (req, res) => {
    const token = req.cookies.token;
    if (!token) return res.status(401).json({ error: "Não autenticado" });

    try {
      const decoded = jwt.verify(token, JWT_SECRET) as any;
      const { songIds } = req.body;
      
      for (let i = 0; i < songIds.length; i++) {
        await supabase.from("playlist_songs")
          .update({ position: i + 1 })
          .eq("playlistId", req.params.id)
          .eq("songId", songIds[i]);
      }
      
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Erro ao reordenar músicas" });
    }
  });

  app.patch("/api/auth/profile", async (req, res) => {
    const token = req.cookies.token;
    if (!token) return res.status(401).json({ error: "Não autenticado" });

    try {
      const decoded = jwt.verify(token, JWT_SECRET) as any;
      const { name, username, email, password, city, age, photoUrl, country, roleInJumas } = req.body;

      const updateData: any = { name, username, email, city, age, photo_url: photoUrl, country, role_in_jumas: roleInJumas };
      if (password) updateData.password = bcrypt.hashSync(password, 10);

      const { error } = await supabase.from("users").update(updateData).eq("id", decoded.id);
      if (error) throw error;

      const userPayload = { id: decoded.id, username, email, name, role: decoded.role, city, age, photoUrl, country, roleInJumas };
      const newToken = jwt.sign(userPayload, JWT_SECRET, { expiresIn: "7d" });
      
      res.cookie("token", newToken, {
        httpOnly: true,
        secure: true,
        sameSite: "none",
        maxAge: 7 * 24 * 60 * 60 * 1000
      });

      res.json({ user: userPayload });
    } catch (error: any) {
      res.status(500).json({ error: "Erro ao atualizar perfil" });
    }
  });

  // Backup/Restore needs special handling for Supabase (simplified here)
  app.get("/api/backup", isAdmin, async (req, res) => {
    try {
      const { data: artists } = await supabase.from("artists").select("*");
      const { data: songbooks } = await supabase.from("songbooks").select("*");
      const { data: songs } = await supabase.from("songs").select("*");
      const { data: academy } = await supabase.from("academy").select("*");
      res.json({ artists, songbooks, songs, academy });
    } catch (error) {
      res.status(500).json({ error: "Erro ao gerar backup" });
    }
  });

  app.get("/api/settings/loading-image", async (req, res) => {
    try {
      const { data: setting } = await supabase.from("app_settings").select("value").eq("key", "loading_image").single();
      res.json({ url: setting?.value || "https://i0.wp.com/schoenstatt.org.br/wp-content/uploads/2017/10/Mater-Admirabilis.jpg?fit=400%2C400&ssl=1" });
    } catch (error) {
      res.status(500).json({ error: "Erro ao buscar imagem de carregamento" });
    }
  });

  app.post("/api/settings/loading-image", isAdmin, async (req, res) => {
    try {
      await supabase.from("app_settings").upsert({ key: 'loading_image', value: req.body.url });
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Erro ao atualizar imagem de carregamento" });
    }
  });

  app.get("/api/settings/app-icon", async (req, res) => {
    try {
      const { data: setting } = await supabase.from("app_settings").select("value").eq("key", "app_icon").single();
      res.json({ url: setting?.value || "https://i0.wp.com/schoenstatt.org.br/wp-content/uploads/2017/10/Mater-Admirabilis.jpg?fit=400%2C400&ssl=1" });
    } catch (error) {
      res.status(500).json({ error: "Erro ao buscar ícone do app" });
    }
  });

  app.post("/api/settings/app-icon", isAdmin, async (req, res) => {
    try {
      await supabase.from("app_settings").upsert({ key: 'app_icon', value: req.body.url });
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Erro ao atualizar ícone do app" });
    }
  });

  // Academy routes
  app.get("/api/academy", async (req, res) => {
    try {
      const { data: items } = await supabase.from("academy").select("*").order("createdAt", { ascending: false });
      res.json({ items });
    } catch (error) {
      res.status(500).json({ error: "Erro ao buscar itens do Academy" });
    }
  });

  app.post("/api/academy", isAdmin, async (req, res) => {
    try {
      const { data: item, error } = await supabase.from("academy").insert([req.body]).select().single();
      if (error) throw error;
      res.json({ item });
    } catch (error) {
      res.status(500).json({ error: "Erro ao criar item no Academy" });
    }
  });

  app.patch("/api/academy/:id", isAdmin, async (req, res) => {
    try {
      const { error } = await supabase.from("academy").update(req.body).eq("id", req.params.id);
      if (error) throw error;
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Erro ao atualizar item no Academy" });
    }
  });

  app.delete("/api/academy/:id", isAdmin, async (req, res) => {
    try {
      const { error } = await supabase.from("academy").delete().eq("id", req.params.id);
      if (error) throw error;
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Erro ao excluir item no Academy" });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static("dist"));
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
