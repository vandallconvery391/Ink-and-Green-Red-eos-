/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { GoogleGenAI } from "@google/genai";
import { motion, AnimatePresence } from "motion/react";
import { 
  Brush, 
  Sparkles, 
  Image as ImageIcon, 
  Loader2, 
  ChevronRight, 
  History, 
  Download, 
  Share2,
  AlertCircle,
  Key,
  Camera
} from 'lucide-react';
import Markdown from 'react-markdown';
import { toPng } from 'html-to-image';
import { cn } from './lib/utils';

// Types
type ArtStyle = 'ink-wash' | 'blue-green' | 'fine-line' | 'impressionist-ink';

interface GenerationResult {
  poem: string;
  analysis: string;
  imageUrl: string;
  style: ArtStyle;
  timestamp: number;
}

const ART_STYLES: { id: ArtStyle; label: string; description: string; icon: React.ReactNode }[] = [
  { 
    id: 'ink-wash', 
    label: '水墨丹青', 
    description: '以墨色深浅表现物象，追求气韵生动。',
    icon: <Brush className="w-5 h-5" />
  },
  { 
    id: 'blue-green', 
    label: '青绿山水', 
    description: '以石青、石绿为主色，富丽堂皇。',
    icon: <Sparkles className="w-5 h-5" />
  },
  { 
    id: 'fine-line', 
    label: '工笔勾描', 
    description: '用笔工整细致，敷色层层渲染。',
    icon: <ImageIcon className="w-5 h-5" />
  },
  { 
    id: 'impressionist-ink', 
    label: '写意墨韵', 
    description: '简练概括，重在传神达意。',
    icon: <Sparkles className="w-5 h-5" />
  }
];

const EXAMPLE_POEMS = [
  "大漠孤烟直，长河落日圆。",
  "明月松间照，清泉石上流。",
  "孤舟蓑笠翁，独钓寒江雪。",
  "接天莲叶无穷碧，映日荷花别样红。"
];

export default function App() {
  const [poem, setPoem] = useState('');
  const [selectedStyle, setSelectedStyle] = useState<ArtStyle>('ink-wash');
  const [isGenerating, setIsGenerating] = useState(false);
  const [result, setResult] = useState<GenerationResult | null>(null);
  const [history, setHistory] = useState<GenerationResult[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const captureRef = React.useRef<HTMLDivElement>(null);

  const handleDownload = async () => {
    if (!result || !captureRef.current) return;
    
    setIsCapturing(true);
    try {
      // Small delay to ensure everything is rendered
      await new Promise(resolve => setTimeout(resolve, 100));
      
      const dataUrl = await toPng(captureRef.current, {
        quality: 1,
        pixelRatio: 2, // Higher quality for download
      });
      
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `墨韵丹青-${result.poem.slice(0, 10)}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error('保存图片失败:', err);
      setError('保存图片失败，请重试。');
    } finally {
      setIsCapturing(false);
    }
  };

  const handleShare = async () => {
    if (!result) return;
    const shareText = `【墨韵丹青】我创作了一幅诗画：\n\n诗句：${result.poem}\n画风：${ART_STYLES.find(s => s.id === result.style)?.label}\n\n快来体验 AI 诗画生成系统吧！`;
    
    try {
      if (navigator.share) {
        await navigator.share({
          title: '墨韵丹青 - AI 诗画生成',
          text: shareText,
          url: window.location.href
        });
      } else {
        await navigator.clipboard.writeText(shareText);
        alert('内容已复制到剪贴板，快去分享吧！');
      }
    } catch (err) {
      console.error('分享失败:', err);
    }
  };

  const generateArt = async () => {
    if (!poem.trim()) {
      setError('请输入一段古诗词。');
      return;
    }

    setIsGenerating(true);
    setError(null);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      
      // 1. Analyze the poem using the standard flash model
      const analysisResponse = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `你是一位精通中国古典文学和传统绘画的艺术大师。
        请分析以下诗句的意境、色彩、构图和关键意象。
        然后，为 AI 图像生成模型提供一段详细的英文提示词（Prompt），要求风格为：${ART_STYLES.find(s => s.id === selectedStyle)?.label}。
        
        诗句：${poem}
        
        输出格式要求：
        1. 意境解析（中文）
        2. 视觉元素（中文）
        3. 英文提示词：[Prompt]`,
      });

      const analysisText = analysisResponse.text;
      
      // Extract prompt
      const promptMatch = analysisText.match(/英文提示词：(.*)/s);
      const imagePrompt = promptMatch ? promptMatch[1].trim() : `A traditional Chinese painting of ${poem}, ${selectedStyle} style, high quality, artistic`;

      // 2. Generate the image using the standard image model (gemini-2.5-flash-image)
      const imageResponse = await ai.models.generateContent({
        model: 'gemini-2.5-flash-image',
        contents: {
          parts: [{ text: imagePrompt }],
        },
        config: {
          imageConfig: {
            aspectRatio: "3:4"
          }
        }
      });

      let imageUrl = '';
      for (const part of imageResponse.candidates[0].content.parts) {
        if (part.inlineData) {
          imageUrl = `data:image/png;base64,${part.inlineData.data}`;
          break;
        }
      }

      if (!imageUrl) throw new Error('未能生成图像。');

      const newResult: GenerationResult = {
        poem,
        analysis: analysisText,
        imageUrl,
        style: selectedStyle,
        timestamp: Date.now()
      };

      setResult(newResult);
      setHistory(prev => [newResult, ...prev].slice(0, 10));
    } catch (err: any) {
      console.error(err);
      setError("生成失败，请稍后重试。");
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="min-h-screen pb-20 px-4 md:px-8">
      {/* Header */}
      <header className="max-w-4xl mx-auto pt-12 pb-8 text-center">
        <motion.h1 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="serif text-5xl md:text-7xl font-bold mb-4 text-[#5A5A40]"
        >
          墨韵丹青
        </motion.h1>
        <motion.p 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
          className="text-lg text-gray-600 serif italic"
        >
          AI 诗画生成系统 —— 将诗意化作画卷
        </motion.p>
      </header>

      <main className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Input & Controls */}
        <div className="lg:col-span-5 space-y-6">
          <section className="card p-8">
            <h2 className="serif text-2xl mb-6 flex items-center gap-2">
              <Brush className="w-6 h-6" /> 挥毫泼墨
            </h2>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">输入诗句</label>
                <textarea
                  value={poem}
                  onChange={(e) => setPoem(e.target.value)}
                  placeholder="例如：孤舟蓑笠翁，独钓寒江雪。"
                  className="w-full h-32 p-4 rounded-2xl border border-gray-200 focus:ring-2 focus:ring-[#5A5A40] focus:border-transparent outline-none resize-none serif text-xl"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                {EXAMPLE_POEMS.map((p, i) => (
                  <button
                    key={i}
                    onClick={() => setPoem(p)}
                    className="text-xs px-3 py-1.5 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 transition-colors"
                  >
                    {p}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-4">选择画风</label>
                <div className="grid grid-cols-2 gap-3">
                  {ART_STYLES.map((style) => (
                    <button
                      key={style.id}
                      onClick={() => setSelectedStyle(style.id)}
                      className={cn(
                        "p-4 rounded-2xl border text-left transition-all",
                        selectedStyle === style.id 
                          ? "border-[#5A5A40] bg-[#5A5A40]/5 ring-1 ring-[#5A5A40]" 
                          : "border-gray-100 hover:border-gray-200 bg-white"
                      )}
                    >
                      <div className={cn(
                        "mb-2 p-2 rounded-lg inline-block",
                        selectedStyle === style.id ? "bg-[#5A5A40] text-white" : "bg-gray-100 text-gray-500"
                      )}>
                        {style.icon}
                      </div>
                      <div className="font-semibold text-sm">{style.label}</div>
                      <div className="text-[10px] text-gray-500 leading-tight mt-1">{style.description}</div>
                    </button>
                  ))}
                </div>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-red-50 text-red-600 text-sm flex items-center gap-2">
                  <AlertCircle className="w-4 h-4" /> {error}
                </div>
              )}

              <button
                onClick={generateArt}
                disabled={isGenerating}
                className={cn(
                  "w-full olive-button py-4 flex items-center justify-center gap-2 text-lg font-medium",
                  isGenerating && "opacity-50 cursor-not-allowed"
                )}
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    正在构思画卷...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-5 h-5" />
                    开始创作
                  </>
                )}
              </button>
            </div>
          </section>

          {/* History */}
          {history.length > 0 && (
            <section className="card p-6">
              <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-4 flex items-center gap-2">
                <History className="w-4 h-4" /> 创作足迹
              </h3>
              <div className="space-y-3">
                {history.map((item, i) => (
                  <button
                    key={i}
                    onClick={() => setResult(item)}
                    className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-gray-50 transition-colors text-left"
                  >
                    <img 
                      src={item.imageUrl} 
                      alt="" 
                      className="w-12 h-12 rounded-lg object-cover"
                      referrerPolicy="no-referrer"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{item.poem}</p>
                      <p className="text-[10px] text-gray-400">{ART_STYLES.find(s => s.id === item.style)?.label}</p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-300" />
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Right Column: Results */}
        <div className="lg:col-span-7">
          <AnimatePresence mode="wait">
            {result ? (
              <motion.div
                key={result.timestamp}
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="space-y-6"
              >
                <div className="card overflow-hidden">
                  <div ref={captureRef} className="relative aspect-[3/4] bg-gray-100">
                    <img
                      src={result.imageUrl}
                      alt="Generated Art"
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                    
                    {/* Vertical Poem Overlay */}
                    <div className="absolute bottom-12 left-8 writing-vertical-rl text-[#1a1a1a] bg-white/40 backdrop-blur-sm p-4 rounded-sm border border-black/5">
                      <p className="serif text-3xl font-bold tracking-[0.5em] leading-relaxed">
                        {result.poem}
                      </p>
                    </div>
                  </div>
                  
                  {/* Action Buttons (Outside the capture area) */}
                  <div className="p-4 bg-white border-t flex justify-end gap-3">
                    <button 
                      onClick={handleDownload}
                      disabled={isCapturing}
                      className={cn(
                        "flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all",
                        "bg-[#5A5A40] text-white hover:opacity-90 disabled:opacity-50"
                      )}
                      title="保存为 PNG"
                    >
                      {isCapturing ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Download className="w-4 h-4" />
                      )}
                      保存画卷 (PNG)
                    </button>
                    <button 
                      onClick={handleShare}
                      className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium border border-gray-200 hover:bg-gray-50 transition-all"
                      title="分享"
                    >
                      <Share2 className="w-4 h-4 text-[#5A5A40]" />
                      分享
                    </button>
                  </div>
                </div>

                <div className="card p-8">
                  <h3 className="serif text-2xl mb-4 border-b pb-2">意境赏析</h3>
                  <div className="prose prose-stone max-w-none">
                    <Markdown>{result.analysis}</Markdown>
                  </div>
                </div>
              </motion.div>
            ) : (
              <div className="h-full min-h-[600px] flex flex-col items-center justify-center text-center p-12 card border-dashed border-2 bg-transparent">
                <div className="w-24 h-24 bg-gray-100 rounded-full flex items-center justify-center mb-6">
                  <Brush className="w-12 h-12 text-gray-300" />
                </div>
                <h3 className="serif text-3xl text-gray-400 mb-2">待君挥毫</h3>
                <p className="text-gray-400 max-w-xs">
                  在左侧输入诗句并选择画风，AI 将为您呈现跨越千年的诗意画卷。
                </p>
              </div>
            )}
          </AnimatePresence>
        </div>
      </main>

      {/* Footer */}
      <footer className="max-w-4xl mx-auto mt-20 text-center text-gray-400 text-sm">
        <p className="serif italic">“诗中有画，画中有诗”</p>
        <p className="mt-2">© 2026 墨韵丹青 —— 传承中华文化之美</p>
      </footer>

      {/* Custom Styles for Vertical Text */}
      <style dangerouslySetInnerHTML={{ __html: `
        .writing-vertical-rl {
          writing-mode: vertical-rl;
          text-orientation: mixed;
        }
      `}} />
    </div>
  );
}
