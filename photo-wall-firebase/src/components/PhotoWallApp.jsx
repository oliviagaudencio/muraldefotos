import React, { useState, useEffect, useMemo } from 'react';
import '../index.css'; 

import { 
    signInAnonymously, 
    signInWithCustomToken, 
    onAuthStateChanged 
} from 'firebase/auth';
import { 
    collection, 
    addDoc, 
    onSnapshot, 
    query, 
    orderBy, 
    serverTimestamp,
    doc,
    deleteDoc
} from 'firebase/firestore';
import { 
    ref, 
    uploadBytes, 
    getDownloadURL, 
    deleteObject 
} from 'firebase/storage';
import { Loader2, Image as ImageIcon, Trash2, Send } from 'lucide-react';

// Importa as instâncias dos serviços do arquivo de serviço
// CORREÇÃO: Adicionada a extensão .js para resolver o erro de módulo
import { auth, db, storage } from '../firebase/firebaseService.js';

// --- Variáveis de Ambiente e Configuração ---
// Mantemos as variáveis globais para compatibilidade com o ambiente de execução (Canvas)
const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';
const initialAuthToken = typeof __initial_auth_token !== 'undefined' 
    ? __initial_auth_token 
    : null;

// --- Componente Principal ---

const PhotoWallApp = () => {
    const [userId, setUserId] = useState(null);
    const [isAuthReady, setIsAuthReady] = useState(false);
    
    // Estados do Formulário de Postagem
    const [legenda, setLegenda] = useState('');
    const [imageFile, setImageFile] = useState(null);
    const [previewUrl, setPreviewUrl] = useState(null);
    
    // Estados do App
    const [posts, setPosts] = useState([]);
    const [isUploading, setIsUploading] = useState(false);
    const [isLoadingFeed, setIsLoadingFeed] = useState(true);
    const [message, setMessage] = useState('');

    // 1. Tratamento da Autenticação
    useEffect(() => {
        // Observa mudanças no estado de autenticação
        const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
            if (user) {
                setUserId(user.uid);
                setIsAuthReady(true);
            } else {
                // Tentativa de login com token ou anônimo
                try {
                    if (initialAuthToken) {
                        await signInWithCustomToken(auth, initialAuthToken);
                    } else {
                        await signInAnonymously(auth);
                    }
                } catch (error) {
                    console.error("Erro ao fazer login:", error);
                    setMessage("Erro na autenticação. Tente recarregar.");
                    setUserId(crypto.randomUUID());
                    setIsAuthReady(true);
                }
            }
        });

        return () => unsubscribeAuth();
    }, []);

    // 2. Listener do Firestore (Feed em Tempo Real)
    useEffect(() => {
        if (!db || !isAuthReady) return;

        setIsLoadingFeed(true);

        // Caminho da coleção (Public Data)
        const postsCollectionRef = collection(db, `artifacts/${appId}/public/data/posts`);
        
        // Consulta para ordenar por data de criação (descendente)
        const q = query(postsCollectionRef, orderBy('dataCriacao', 'desc'));

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const fetchedPosts = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
            setPosts(fetchedPosts);
            setIsLoadingFeed(false);
        }, (error) => {
            console.error("Erro ao carregar o feed:", error);
            setMessage("Erro ao carregar posts. Verifique as regras do Firestore.");
            setIsLoadingFeed(false);
        });

        // Limpeza do listener
        return () => unsubscribe();
    }, [isAuthReady]);

    // Lógica para Simular a Seleção da Imagem
    const handleImageChange = (e) => {
        const file = e.target.files[0];
        if (file) {
            setImageFile(file);
            // Cria uma URL temporária para pré-visualização no navegador
            setPreviewUrl(URL.createObjectURL(file));
        } else {
            setImageFile(null);
            setPreviewUrl(null);
        }
    };

    const isFormValid = useMemo(() => {
        return imageFile && legenda.trim().length > 0;
    }, [imageFile, legenda]);
    
    // 3. Lógica Principal de Postagem
    const handlePost = async () => {
        if (!isFormValid || isUploading || !userId) return;

        setIsUploading(true);
        setMessage('Enviando...');

        try {
            // 1. Upload do Arquivo para o Storage
            const timestamp = Date.now();
            // Caminho que aponta para a pasta \atividade01
            const storagePath = `atividade01/${timestamp}_${imageFile.name}`;
            const storageRef = ref(storage, storagePath);
            
            await uploadBytes(storageRef, imageFile, { contentType: imageFile.type });

            // 2. Obter a URL de Download
            const imageUrl = await getDownloadURL(storageRef);

            // 3. Criar Documento no Firestore
            const postsCollectionRef = collection(db, `artifacts/${appId}/public/data/posts`);
            
            await addDoc(postsCollectionRef, {
                imageUrl: imageUrl,
                legenda: legenda.trim(),
                dataCriacao: serverTimestamp(),
                userId: userId,
                storagePath: storagePath // Necessário para a exclusão
            });

            // 4. Limpar e Feedback
            setLegenda('');
            setImageFile(null);
            setPreviewUrl(null);
            setMessage('Postagem enviada com sucesso!');

        } catch (error) {
            console.error("Erro durante a postagem:", error);
            setMessage(`Erro ao postar: ${error.message}`);
        } finally {
            setIsUploading(false);
        }
    };

    // 4. Lógica de Exclusão
    const handleDelete = async (postId, storagePath) => {
        if (!userId) {
            setMessage('Você deve estar logado para deletar posts.');
            return;
        }

        if (!window.confirm("Tem certeza que deseja excluir esta postagem?")) return;

        try {
            // 1. Excluir o Documento do Firestore
            const postDocRef = doc(db, `artifacts/${appId}/public/data/posts`, postId);
            await deleteDoc(postDocRef);

            // 2. Excluir o Arquivo do Storage
            const storageRefToDelete = ref(storage, storagePath);
            await deleteObject(storageRefToDelete);

            setMessage('Postagem e arquivo excluídos com sucesso!');
        } catch (error) {
            console.error("Erro ao excluir:", error);
            setMessage(`Erro ao excluir. Verifique as permissões. Detalhe: ${error.message}`);
        }
    };

    // --- Componentes de UI ---

    const PostCard = ({ post }) => {
        const isOwner = post.userId === userId;
        const formattedDate = post.dataCriacao?.toDate ? post.dataCriacao.toDate().toLocaleDateString('pt-BR') : 'Carregando...';

        return (
            <div className="bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden transition duration-300 hover:shadow-xl">
                <div className="relative w-full h-80 bg-gray-100 flex items-center justify-center">
                    <img 
                        src={post.imageUrl || `https://placehold.co/600x400/CCCCCC/000000?text=Imagem+Indispon\u00edvel`}
                        alt={post.legenda}
                        className="w-full h-full object-cover"
                        onError={(e) => { e.target.onerror = null; e.target.src = "https://placehold.co/600x400/CCCCCC/000000?text=Imagem+Indispon\u00edvel" }}
                    />
                </div>
                <div className="p-4">
                    <p className="text-gray-900 font-semibold text-lg break-words">{post.legenda}</p>
                    <div className="flex justify-between items-center mt-2 text-sm text-gray-500">
                        <span>Postado em: {formattedDate}</span>
                        {isOwner && (
                            <button
                                onClick={() => handleDelete(post.id, post.storagePath)}
                                className="text-red-500 hover:text-red-700 p-1 rounded-full hover:bg-red-50 transition"
                                title="Excluir Postagem"
                            >
                                <Trash2 size={18} />
                            </button>
                        )}
                    </div>
                </div>
            </div>
        );
    };

    if (!isAuthReady) {
        return (
            <div className="flex justify-center items-center h-screen bg-gray-50">
                <Loader2 className="animate-spin text-indigo-500 mr-2" size={24} />
                <span className="text-lg text-gray-700">Conectando ao Firebase...</span>
            </div>
        );
    }
    
    return (
        <div className="min-h-screen bg-gray-50 p-4 sm:p-8 font-sans">
            <header className="text-center mb-8">
                <h1 className="text-4xl font-extrabold text-gray-900">Mural de Fotos <span className="text-indigo-600">Firebase</span></h1>
                <p className="text-md text-gray-500 mt-2">Storage + Firestore em tempo real. (Seu User ID: <span className="font-mono text-xs bg-gray-200 p-1 rounded">{userId}</span>)</p>
            </header>
            
            {/* Seção de Mensagens */}
            {message && (
                <div className={`p-3 mb-6 rounded-lg text-center font-medium ${message.startsWith('Erro') ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}>
                    {message}
                </div>
            )}

            {/* Seção de Novo Post */}
            <div className="max-w-xl mx-auto bg-white p-6 sm:p-8 rounded-xl shadow-2xl mb-10">
                <h2 className="text-2xl font-bold text-gray-800 mb-6 border-b pb-3">Nova Postagem</h2>
                
                {/* Visualização da Imagem */}
                <div className="mb-6 h-40 border-2 border-dashed border-gray-300 rounded-lg flex items-center justify-center overflow-hidden">
                    {previewUrl ? (
                        <img src={previewUrl} alt="Pré-visualização" className="w-full h-full object-cover" />
                    ) : (
                        <div className="text-gray-400 flex flex-col items-center">
                            <ImageIcon size={32} />
                            <span className="mt-1 text-sm">Nenhuma imagem selecionada</span>
                        </div>
                    )}
                </div>

                {/* Campo de Legenda */}
                <input
                    type="text"
                    placeholder="Digite sua legenda aqui..."
                    value={legenda}
                    onChange={(e) => setLegenda(e.target.value)}
                    className="w-full p-3 border border-gray-300 rounded-lg mb-4 focus:ring-indigo-500 focus:border-indigo-500 transition"
                    disabled={isUploading}
                />

                <div className="flex space-x-4">
                    {/* Botão de Seleção de Arquivo */}
                    <label className="flex-1 cursor-pointer inline-flex items-center justify-center px-4 py-3 border border-gray-300 shadow-sm text-sm font-medium rounded-lg text-gray-700 bg-white hover:bg-gray-50 transition">
                        <ImageIcon size={18} className="mr-2" />
                        {imageFile ? imageFile.name.substring(0, 15) + '...' : 'Selecionar Imagem'}
                        <input 
                            type="file" 
                            accept="image/*" 
                            className="hidden" 
                            onChange={handleImageChange}
                            disabled={isUploading}
                        />
                    </label>

                    {/* Botão de Postar */}
                    <button
                        onClick={handlePost}
                        disabled={!isFormValid || isUploading}
                        className={`flex-1 inline-flex items-center justify-center px-4 py-3 border border-transparent text-sm font-medium rounded-lg shadow-sm text-white transition ${isFormValid && !isUploading ? 'bg-indigo-600 hover:bg-indigo-700' : 'bg-indigo-400 cursor-not-allowed'}`}
                    >
                        {isUploading ? (
                            <>
                                <Loader2 className="animate-spin mr-2" size={18} />
                                Enviando...
                            </>
                        ) : (
                            <>
                                <Send size={18} className="mr-2" />
                                Postar
                            </>
                        )}
                    </button>
                </div>
            </div>

            {/* Seção do Mural (Feed) */}
            <h2 className="text-3xl font-bold text-gray-800 text-center mb-6">Mural de Postagens</h2>
            
            {isLoadingFeed && (
                <div className="flex justify-center items-center h-32">
                    <Loader2 className="animate-spin text-indigo-500 mr-2" size={24} />
                    <span className="text-lg text-gray-700">Carregando posts...</span>
                </div>
            )}

            {!isLoadingFeed && posts.length === 0 && (
                <div className="text-center p-10 bg-white rounded-xl shadow-lg max-w-xl mx-auto">
                    <p className="text-xl text-gray-500">Nenhuma postagem encontrada ainda.</p>
                    <p className="text-sm text-gray-400 mt-2">Seja o primeiro a postar!</p>
                </div>
            )}

            <div className="max-w-3xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-8">
                {posts.map(post => (
                    <PostCard key={post.id} post={post} />
                ))}
            </div>

            <footer className="text-center mt-10 text-sm text-gray-500 border-t pt-4">
                Desenvolvido com React, Firebase Firestore e Storage.
            </footer>
        </div>
    );
};

export default PhotoWallApp;