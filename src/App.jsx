import React, { useState, useEffect } from 'react';
import DOMPurify from 'dompurify';

const API_URL = import.meta.env.VITE_API_URL;
const API_KEY = import.meta.env.VITE_API_KEY;

function App() {
  const [page, setPage] = useState('home');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  // File Upload State
  const [selectedFiles, setSelectedFiles] = useState([]);

  // Learning State
  const [currentWord, setCurrentWord] = useState(null);
  const [mode, setMode] = useState('en_to_id');
  const [answer, setAnswer] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [isEditing, setIsEditing] = useState(false);

  // Edit Form State
  const [editEn, setEditEn] = useState('');
  const [editId, setEditId] = useState('');

  // Security: Sanitize text to prevent XSS
  const sanitizeText = (text) => {
    return DOMPurify.sanitize(text, { ALLOWED_TAGS: [] });
  };

  // Helper: Add API key to headers
  const getAuthHeaders = () => ({
    'x-api-key': API_KEY,
    'Content-Type': 'application/json'
  });

  // Fetch a random word
  const fetchWord = async () => {
    setLoading(true);
    setFeedback(null);
    setAnswer('');
    try {
      const res = await fetch(`${API_URL}/word`);
      if (!res.ok) {
        if (res.status === 404) {
          setMessage('Database kosong. Silakan upload CSV.');
          setPage('home');
        } else {
          throw new Error('Failed to fetch');
        }
        return;
      }
      const data = await res.json();
      setCurrentWord(data);
    } catch (err) {
      console.error(err);
      setMessage('Error fetching word.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (page === 'learning' && !currentWord) {
      fetchWord();
    }
  }, [page]);

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      const newFiles = Array.from(e.target.files);

      // Validate file types
      const invalidFiles = newFiles.filter(file => !file.name.endsWith('.csv'));
      if (invalidFiles.length > 0) {
        setMessage('Error: Hanya file CSV yang diperbolehkan!');
        return;
      }

      // Validate file sizes (max 10MB each)
      const oversizedFiles = newFiles.filter(file => file.size > 10 * 1024 * 1024);
      if (oversizedFiles.length > 0) {
        setMessage('Error: File terlalu besar! Maksimal 10MB per file.');
        return;
      }

      setSelectedFiles(prev => [...prev, ...newFiles]);
    }
    e.target.value = '';
  };

  const removeFile = (index) => {
    setSelectedFiles(prev => prev.filter((_, i) => i !== index));
  };

  const handleUploadAll = async () => {
    if (selectedFiles.length === 0) {
      setMessage('Pilih file CSV terlebih dahulu.');
      return;
    }

    setLoading(true);
    let totalCount = 0;
    let successCount = 0;
    let errors = [];

    for (const file of selectedFiles) {
      const formData = new FormData();
      formData.append('file', file);

      try {
        const res = await fetch(`${API_URL}/upload-csv`, {
          method: 'POST',
          headers: {
            'x-api-key': API_KEY
          },
          body: formData,
        });

        if (!res.ok) {
          const errorData = await res.json();
          throw new Error(errorData.error || 'Upload failed');
        }

        const data = await res.json();
        totalCount += data.count || 0;
        successCount++;
      } catch (err) {
        console.error(`Failed to upload ${file.name}:`, err);
        errors.push(`${file.name}: ${err.message}`);
      }
    }

    if (errors.length > 0) {
      setMessage(`Upload selesai dengan error:\n${errors.join('\n')}\n${successCount}/${selectedFiles.length} file berhasil. Total ${totalCount} kata baru.`);
    } else {
      setMessage(`Upload selesai! ${successCount}/${selectedFiles.length} file berhasil. Total ${totalCount} kata baru.`);
    }

    setSelectedFiles([]);
    setLoading(false);
  };

  const updateStatus = async (id, status) => {
    try {
      const res = await fetch(`${API_URL}/word/${id}/status`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ status })
      });

      if (!res.ok) {
        throw new Error('Failed to update status');
      }
    } catch (err) {
      console.error('Failed to update status', err);
    }
  };

  const handleSkip = async () => {
    if (currentWord) {
      await updateStatus(currentWord.id, 'X');
    }
    fetchWord();
  };

  const checkAnswer = (e) => {
    e?.preventDefault();
    if (!currentWord) return;

    const inputClean = sanitizeText(answer).trim().toLowerCase();
    let target = '';

    if (mode === 'en_to_id') {
      target = currentWord.indonesia.id_word.toLowerCase();
    } else {
      target = currentWord.english.en_word.toLowerCase();
    }

    if (inputClean === target) {
      setFeedback('correct');
      updateStatus(currentWord.id, 'Y');
      setTimeout(() => {
        fetchWord();
      }, 1500);
    } else {
      setFeedback('wrong');
    }
  };

  const handleEditOpen = () => {
    setEditEn(currentWord.english.en_word);
    setEditId(currentWord.indonesia.id_word);
    setIsEditing(true);
  };

  const handleEditSave = async () => {
    if (!editEn || !editId) return;

    const sanitizedEn = sanitizeText(editEn);
    const sanitizedId = sanitizeText(editId);

    if (sanitizedEn.length > 255 || sanitizedId.length > 255) {
      alert('Kata terlalu panjang! Maksimal 255 karakter.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/word/${currentWord.id}`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({ en_word: sanitizedEn, id_word: sanitizedId })
      });

      if (!res.ok) {
        throw new Error('Failed to update word');
      }

      setCurrentWord({
        ...currentWord,
        english: { ...currentWord.english, en_word: sanitizedEn },
        indonesia: { ...currentWord.indonesia, id_word: sanitizedId }
      });
      setIsEditing(false);
    } catch (err) {
      alert('Gagal menyimpan perubahan: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 flex items-center justify-center p-4 font-sans">

      {/* Container */}
      <div className="w-full max-w-xl relative">

        {/* Decorative blobs */}
        <div className="absolute -top-20 -left-20 w-72 h-72 bg-purple-500 rounded-full mix-blend-multiply filter blur-xl opacity-30 animate-pulse"></div>
        <div className="absolute -bottom-20 -right-20 w-72 h-72 bg-cyan-500 rounded-full mix-blend-multiply filter blur-xl opacity-30 animate-pulse"></div>

        {/* Main Card */}
        <div className="relative bg-white/10 backdrop-blur-2xl border border-white/20 rounded-3xl shadow-2xl overflow-hidden">

          {/* Top accent bar */}
          <div className="h-1 bg-gradient-to-r from-cyan-400 via-purple-500 to-pink-500"></div>

          {/* Loading Overlay */}
          {loading && (
            <div className="absolute inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center">
              <div className="flex flex-col items-center gap-3">
                <div className="w-12 h-12 border-4 border-white/30 border-t-cyan-400 rounded-full animate-spin"></div>
                <span className="text-white/80 text-sm">Memproses...</span>
              </div>
            </div>
          )}

          {/* ==================== HOME PAGE ==================== */}
          {page === 'home' && (
            <div className="p-8 md:p-10">
              {/* Header */}
              <div className="text-center mb-8">
                <h1 className="text-4xl md:text-5xl font-black text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-purple-400 mb-3">
                  Vocab Master
                </h1>
                <p className="text-white/60 text-lg">
                  Tingkatkan kosakata Inggrismu dengan cara yang menyenangkan!
                </p>
              </div>

              {/* Upload Section */}
              <div className="bg-white/5 border border-white/10 rounded-2xl p-6 mb-6">
                <h2 className="text-white font-semibold mb-4 flex items-center gap-2">
                  <span className="text-2xl">📁</span> Upload File CSV
                </h2>

                {/* File input */}
                <label className="block cursor-pointer mb-4">
                  <div className="border-2 border-dashed border-white/20 hover:border-cyan-400/50 rounded-xl p-6 text-center transition-all duration-300 hover:bg-white/5">
                    <div className="text-4xl mb-2">➕</div>
                    <span className="text-white/70">Klik untuk menambah file CSV</span>
                    <p className="text-white/40 text-sm mt-1">Format: en, id, ... (Max 10MB per file)</p>
                  </div>
                  <input
                    type="file"
                    className="hidden"
                    accept=".csv"
                    multiple
                    onChange={handleFileChange}
                  />
                </label>

                {/* File list */}
                {selectedFiles.length > 0 && (
                  <div className="space-y-2 mb-4 max-h-40 overflow-y-auto">
                    {selectedFiles.map((file, index) => (
                      <div key={index} className="flex items-center justify-between bg-white/10 rounded-lg px-4 py-2">
                        <span className="text-white/80 text-sm truncate flex-1">{file.name}</span>
                        <button
                          onClick={() => removeFile(index)}
                          className="text-red-400 hover:text-red-300 ml-2 text-lg font-bold"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Upload button */}
                {selectedFiles.length > 0 && (
                  <button
                    onClick={handleUploadAll}
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-white font-bold shadow-lg hover:shadow-emerald-500/30 hover:scale-[1.02] active:scale-95 transition-all duration-200"
                  >
                    Upload {selectedFiles.length} File
                  </button>
                )}
              </div>

              {/* Message */}
              {message && (
                <div className="bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 px-4 py-3 rounded-xl mb-6 text-center whitespace-pre-line">
                  {message}
                </div>
              )}

              {/* Start Learning Button */}
              <button
                onClick={() => {
                  setMessage('');
                  setPage('learning');
                  fetchWord();
                }}
                className="w-full py-4 rounded-xl bg-gradient-to-r from-purple-500 to-pink-500 text-white font-bold text-xl shadow-lg hover:shadow-purple-500/30 hover:scale-[1.02] active:scale-95 transition-all duration-200"
              >
                🚀 Mulai Belajar
              </button>
            </div>
          )}

          {/* ==================== LEARNING PAGE ==================== */}
          {page === 'learning' && (
            <div className="p-6 md:p-10">
              {/* Header */}
              <div className="flex justify-between items-center mb-8">
                <button
                  onClick={() => setPage('home')}
                  className="text-white/60 hover:text-white transition flex items-center gap-1"
                >
                  ← Kembali
                </button>

                {/* Mode Toggle */}
                <div className="flex bg-white/10 rounded-lg p-1">
                  <button
                    onClick={() => setMode('en_to_id')}
                    className={`px-3 py-1.5 rounded-md text-sm font-medium transition-all duration-200 ${mode === 'en_to_id' ? 'bg-gradient-to-r from-cyan-500 to-purple-500 text-white shadow-lg' : 'text-white/60 hover:text-white'
                      }`}
                  >
                    🇺🇸 → 🇮🇩
                  </button>
                  <button
                    onClick={() => setMode('id_to_en')}
                    className={`px-3 py-1.5 rounded-md text-sm font-medium transition-all duration-200 ${mode === 'id_to_en' ? 'bg-gradient-to-r from-cyan-500 to-purple-500 text-white shadow-lg' : 'text-white/60 hover:text-white'
                      }`}
                  >
                    🇮🇩 → 🇺🇸
                  </button>
                </div>
              </div>

              {/* Quiz */}
              {currentWord ? (
                <div className="text-center">
                  {/* Question */}
                  <div className="mb-8">
                    <span className="uppercase tracking-widest text-xs font-bold text-white/40">
                      Terjemahkan kata ini
                    </span>
                    <h2 className="text-4xl md:text-5xl font-black text-white mt-3 break-words">
                      {mode === 'en_to_id' ? currentWord.english.en_word : currentWord.indonesia.id_word}
                    </h2>
                  </div>

                  {/* Feedback */}
                  {feedback === 'correct' && (
                    <div className="mb-6 py-3 px-6 bg-emerald-500/20 border border-emerald-500/30 rounded-xl text-emerald-300 font-bold text-lg animate-bounce">
                      🎉 Benar! Memuat kata selanjutnya...
                    </div>
                  )}
                  {feedback === 'wrong' && (
                    <div className="mb-6 py-3 px-6 bg-red-500/20 border border-red-500/30 rounded-xl text-red-300 font-bold text-lg">
                      ❌ Salah, coba lagi!
                    </div>
                  )}

                  {/* Answer Input */}
                  <form onSubmit={checkAnswer} className="mb-6">
                    <input
                      type="text"
                      value={answer}
                      onChange={(e) => {
                        setAnswer(e.target.value);
                        if (feedback === 'wrong') setFeedback(null);
                      }}
                      placeholder="Ketik jawabanmu..."
                      maxLength={255}
                      className="w-full bg-white/10 border-2 border-white/20 focus:border-cyan-400 text-white placeholder-white/40 text-center text-2xl font-semibold py-4 rounded-2xl outline-none transition-all duration-200"
                      autoFocus
                    />
                  </form>

                  {/* Action Buttons */}
                  <div className="grid grid-cols-3 gap-3">
                    <button
                      onClick={checkAnswer}
                      className="py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-green-500 text-white font-bold shadow-lg hover:shadow-emerald-500/30 hover:scale-105 active:scale-95 transition-all duration-200"
                    >
                      Submit
                    </button>
                    <button
                      onClick={handleEditOpen}
                      className="py-3 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-500 text-white font-bold shadow-lg hover:shadow-blue-500/30 hover:scale-105 active:scale-95 transition-all duration-200"
                    >
                      Edit
                    </button>
                    <button
                      onClick={handleSkip}
                      className="py-3 rounded-xl bg-white/10 border border-white/20 text-white/80 font-bold hover:bg-white/20 hover:scale-105 active:scale-95 transition-all duration-200"
                    >
                      Skip
                    </button>
                  </div>
                </div>
              ) : (
                !loading && (
                  <p className="text-center text-white/60">Belum ada data. Upload CSV dulu ya!</p>
                )
              )}

              {/* Edit Modal */}
              {isEditing && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                  <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setIsEditing(false)}></div>
                  <div className="relative bg-slate-800 border border-white/10 p-6 rounded-2xl shadow-2xl w-full max-w-sm">
                    <h3 className="text-xl font-bold text-white mb-5">Edit Kata</h3>
                    <div className="space-y-4">
                      <div>
                        <label className="block text-xs font-bold text-white/50 uppercase mb-1">English</label>
                        <input
                          value={editEn}
                          onChange={e => setEditEn(e.target.value)}
                          maxLength={255}
                          className="w-full p-3 bg-white/10 border border-white/20 rounded-xl text-white focus:border-cyan-400 outline-none transition"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-white/50 uppercase mb-1">Indonesia</label>
                        <input
                          value={editId}
                          onChange={e => setEditId(e.target.value)}
                          maxLength={255}
                          className="w-full p-3 bg-white/10 border border-white/20 rounded-xl text-white focus:border-cyan-400 outline-none transition"
                        />
                      </div>
                    </div>
                    <div className="mt-6 flex justify-end gap-3">
                      <button onClick={() => setIsEditing(false)} className="px-5 py-2 rounded-lg text-white/60 hover:text-white transition">
                        Batal
                      </button>
                      <button onClick={handleEditSave} className="px-5 py-2 rounded-lg bg-gradient-to-r from-cyan-500 to-purple-500 text-white font-bold hover:scale-105 active:scale-95 transition-all">
                        Simpan
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <p className="text-center text-white/30 text-sm mt-6">Vocab Master © 2026</p>
      </div>
    </div>
  );
}

export default App;
