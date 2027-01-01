---
title: 注意力变体：MHA → MQA → GQA → MLA
tags: [Algorithm]
createdAt: 2026-05-10
updatedAt: 2026-05-10
---

**注意力变体**都在回答同一个问题：**KV Cache 太大**。从 **MHA**（每个 Query 头各有一套 `K / V`）出发，**MQA** 让所有头共享 1 套、**GQA** 分组共享，**MLA** 更进一步把 `K / V` 低秩压缩成 latent 再缓存；它们都不改「缩放点积注意力」的打分方式，改的是 `K / V` 怎么来、怎么存。

## 从 MHA 的缓存开销说起

- **MHA 基准**：`n_h` 个 Query 头，每头各有一套 `K / V`（每头维度 `d_h`）。
- **缓存大小**：推理时每层每个 token 要存 `2 × n_h × d_h` 个数（`K`、`V` 各一份）。
- **算例**：`n_h = 128`、`d_h = 128` → 每层每 token 32768 个数；上下文一长，显存容量与带宽就成了瓶颈。
- **三条省法**：
  - **少存**：MQA / GQA 减少独立的 K/V 头数；
  - **压缩存**：MLA 不减少头数，把 K/V 压成低维 latent 再缓存；
  - **少算**：滑动窗口 / 稀疏 / 线性注意力（见「其他重要变体」）。
- **不变的打分公式**：仍是 `softmax(QKᵀ / √d_k) V`，自注意力与 KV Cache 的基础见 Transformer 架构、Decoder-only 架构两篇笔记，不重复。

## MHA：多头注意力（基准）

- 每个 Query 头 `i` 有独立的 `W_Q^i / W_K^i / W_V^i`，各自算 `q_i / k_i / v_i` 做注意力，再拼接投影。
- 有 `n_h` 个 K/V 头，缓存最大，是后续所有变体的对照基准。
- 代表：原论文 Transformer、GPT-3 等早期模型。

## MQA：所有头共享一份 K / V

- **做法**：保留 `n_h` 个 Query 头，但只有 **1 个** K/V 头；所有 Query 头都和同一份 `K / V` 打分。
- **缓存**：每层每 token 从 `2 × n_h × d_h` 降到 `2 × d_h`，约省到 `1 / n_h`。
- **取舍**：推理显存和带宽大省，但效果通常略低于 MHA。
- 代表：PaLM、Falcon、StarCoder。

## GQA：分组共享 K / V

- **做法**：把 `n_h` 个 Query 头分成 `g` 组，每组共享 1 个 K/V 头；`g = 1` 退化为 MQA，`g = n_h` 退化为 MHA。
- **缓存**：`2 × g × d_h`，介于 MQA 与 MHA 之间；`g` 就是调节「省多少缓存」与「效果」的旋钮。
- **工程**：GQA 论文用约 5% 的原始预训练步数，把已有 MHA 模型 **uptrain** 成 GQA，效果接近 MHA，不必从头训练。
- **例子**：LLaMA 3 8B 用 32 个 Query 头、8 个 K/V 头（`g = 8`）。
- 代表：LLaMA 2 / 3、Mistral、Qwen2 等主流开源模型。

## MLA：低秩压缩 + 解耦 RoPE

MQA / GQA 靠「少几个 K/V 头」省缓存，会损失表达能力；**MLA（Multi-head Latent Attention）** 换了个思路：**头数不减少，但把每个 token 的 K/V 压成低维 latent 再缓存**。

![MLA：h_t 经 W_DKV 下投影成 latent c_KV，用时经 W_UK / W_UV 投影回 K / V；位置走单独的 W_KR → k_R 解耦 RoPE 路径；缓存只存 c_KV 与 k_R](images/attention-variants/mla-flow.svg)

**看图要点**：上面是内容路径，`h_t → W_DKV → c_KV → W_UK / W_UV → K、V`；下面是位置路径，`h_t → W_KR → k_R` 加 RoPE；中间紫框是**唯一进缓存的两样东西**：`c_KV` 和 `k_R`。

- **下投影**：token 隐状态 `h_t` 经 `W^{DKV}` 压成低维 latent `c_t^{KV}`（维度 `d_c`）。
- **上投影**：用时再用 `W^{UK}`、`W^{UV}` 把 latent 投影回各头的 `K^C`、`V^C`。
- **解耦 RoPE**：位置信息单独走一条小路——`h_t` 经 `W^{KR}` 得到 `k_t^R` 并施加 RoPE，Query 也对应拆出 `q_t^R`，单独算位置打分，再与内容打分相加。这样 RoPE 不会破坏 latent 的低秩结构。
- **缓存**：只存 `c_t^{KV}` 与 `k_t^R`，每层每 token 缓存 = `d_c + d_h^R`。
- **为什么能压**：`K / V` 被看成低秩矩阵——先压到低维 latent、用时再升回去，矩阵里的信息量并没有按头数线性增长。
- **latent 是什么**：`c_t^{KV}` 既不是 `K` 也不是 `V`，而是模型学出来的**中间压缩向量**——所有头共享这一份，本身没有直观含义，用时再经 `W^{UK}`、`W^{UV}` 展开回各头的 `K / V`；压的是对注意力打分有用的信息，所以 512 维也够还原。
- **和 CNN 下采样的区别**：直觉上都像「降维但保留核心信息」，但 MLA 更像 **ResNet 的 bottleneck（先 1×1 降维再升维）或自编码器的瓶颈层**，不是 CNN 那种不可逆的空间下采样：
  - **压的对象**：CNN 下采样（池化 / stride 卷积）压的是**空间分辨率**，token 数变少、感受野变大；MLA 不减 token 数，压的是每个 token 的 **K/V 特征维度**。
  - **是否还原**：CNN 下采样有意丢细节、不还原；MLA 压完还要升回去，目标是注意力效果不降，本质是**低秩重参数化**。
  - **省的东西**：CNN 下采样省后续计算量；MLA 主要省**推理时的 KV Cache 显存与带宽**（投影矩阵仍在，推理时可吸收进 Q / O）。
- **算例（DeepSeek-V2）**：`n_h = 128`、`d_h = 128`、`d_c = 512`、`d_h^R = 64` → 同配置 MHA 每层每 token 为 `2 × 128 × 128 = 32768`，MLA 为 `512 + 64 = 576`，约 **1 / 57**。
- **推理技巧（矩阵吸收）**：可把 `W^{UK}`、`W^{UV}` 吸收进 `Q / O` 的投影矩阵，推理时不必显式还原完整 `K / V`，只是实现更复杂。
- **补充**：训练时 MLA 还会压缩 Query（`d_c' = 1536`）省训练显存，不影响推理的 KV Cache 大小。
- **效果与代表**：DeepSeek-V2 报告效果不低于同规模 MHA；代表模型 DeepSeek-V2、DeepSeek-V3。
- **注意**：MLA 不是新的打分公式，打分仍是缩放点积注意力；变的是 `K / V` 的生成方式与缓存内容。

## 四种变体对比

![注意力变体对比：MHA 每头独立 K/V，MQA 所有头共享 1 套，GQA 6 头分 2 组共享，MLA 缓存 latent 加 RoPE key，以及每层每 token 的缓存公式](images/attention-variants/head-sharing.svg)

**看图要点**：蓝框是 Query 头，青框是 K/V 头，紫框是 MLA 的缓存内容；连线表示「哪些 Query 头共用同一份 K/V」。下面一行的公式就是每层每 token 的 KV Cache 大小。

| 变体 | K/V 头数 | 每层每 token KV Cache | 核心思路 | 取舍 | 代表模型 |
| --- | --- | --- | --- | --- | --- |
| MHA | `n_h` | `2 · n_h · d_h` | 每头独立 K/V | 效果基准，缓存最大 | 原论文 Transformer、GPT-3 |
| MQA | 1 | `2 · d_h` | 所有头共享 1 套 K/V | 最省缓存，效果略降 | PaLM、Falcon、StarCoder |
| GQA | `g` | `2 · g · d_h` | 分 `g` 组共享 K/V | 省缓存与效果的折中 | LLaMA 2 / 3、Mistral、Qwen2 |
| MLA | 存 latent，不存完整 K/V | `d_c + d_h^R` | 低秩压缩 + 解耦 RoPE | 压缩最狠、效果不降，实现复杂 | DeepSeek-V2 / V3 |

- 符号：`n_h` Query 头数 · `g` K/V 组数 · `d_h` 每头维度 · `d_c` latent 维度 · `d_h^R` 解耦 RoPE 维度。
- 换算关系：`g = 1` 即 MQA，`g = n_h` 即 MHA；MLA 的 `d_c + d_h^R` 与 `2 · g · d_h` 可以互相换算成「相当于多少个 GQA 组」。

## 工程取舍与选型

- **MQA**：缓存最省，但质量损失较明显；适合对吞吐极致敏感、能接受一点效果损失的场景。
- **GQA**：当前主流默认——缓存比 MHA 小得多、效果接近；按显存预算调 `g` 即可，是最省心的选型。
- **MLA**：压缩率最高、效果不降，但解耦 RoPE、矩阵吸收、推理实现都更复杂；适合大规模推理成本敏感的场景（DeepSeek 系列）。
- **趋势**：新模型基本不再用纯 MHA；MQA 已少见，GQA 最普及，MLA 及稀疏化方案在头部模型里扩散。

## 其他重要变体

除了「压缩或共享 K/V」，还有三类常见思路：**局部**、**稀疏**、**线性**。它们省的主要是计算量，常与 GQA / MLA 等方案叠加使用。

| 变体 | 思路 | 复杂度 | 代表模型 |
| --- | --- | --- | --- |
| 滑动窗口注意力 | 每个 token 只看最近 `W` 个 token | 每层 `O(n · W)` | Mistral 7B |
| 稀疏注意力 | 只计算部分 token 对（固定模式或动态选 top-k） | 低于 `O(n²)` | DeepSeek NSA / DSA |
| 线性注意力 | 用核函数 / 门控 delta rule 改写注意力，去掉 softmax 二次项 | `O(n)` | Qwen3-Next（Gated DeltaNet 混合） |

- **滑动窗口注意力（Sliding Window Attention）**：每个位置只看最近 `W` 个 token（Mistral 7B 取 `W = 4096`）；多层堆叠后感受野逐层扩大。局限：单层看不到窗口外的信息，长上下文里常与全局注意力层混合。
- **稀疏注意力（Sparse Attention）**：只算部分 `(i, j)` 打分，如局部窗口 + 全局 token、块稀疏，或动态选 top-k 相关 token。DeepSeek 的 NSA（Native Sparse Attention）用「压缩 + 选择 + 滑动窗口」三路并行；DSA（DeepSeek Sparse Attention）用轻量索引器挑 top-k token。目的都是把长上下文的 `O(n²)` 降下来。
- **线性注意力（Linear Attention）**：把 `softmax(QKᵀ)V` 改写成核函数特征映射 + 累积状态，复杂度降到 `O(n)`；Qwen3-Next 采用 Gated DeltaNet（带门控的 delta rule）与少量标准注意力层混合，兼顾效率与效果。
- **注意**：这些方法省的是计算量，不一定省 KV Cache；实际模型里常和 GQA / MLA 这类 K/V 共享或压缩方案一起用。

## 术语速查

| 术语 | 一句话解释 |
| --- | --- |
| MHA | 多头注意力，每个 Query 头独立一套 K/V |
| MQA | 多查询注意力，所有 Query 头共享 1 套 K/V |
| GQA | 分组查询注意力，`g` 组 Query 头各共享 1 套 K/V |
| MLA | 多头潜在注意力，K/V 压成 latent 缓存，位置走解耦 RoPE |
| K/V 头数 | 独立 K/V 的数量，直接决定 KV Cache 大小 |
| latent `c^{KV}` | MLA 压缩后的 KV 向量，维度 `d_c` |
| 解耦 RoPE | MLA 把位置编码拆到单独的 `k^R` 上，不参与低秩压缩 |
| 矩阵吸收 | 推理时把上投影矩阵合并进 Q / O 投影，不显式还原 K/V |
| 滑动窗口注意力 | 每个 token 只看最近 `W` 个 token |
| 稀疏注意力 | 只计算部分 token 对，降低长上下文开销 |
| 线性注意力 | 去掉 softmax 二次项，复杂度降到 `O(n)` |
| NSA / DSA | DeepSeek 的稀疏注意力方案（Native Sparse Attention / DeepSeek Sparse Attention） |

> 记忆锚点：**注意力变体都在省 KV Cache——MQA 全共享、GQA 分组共享、MLA 压成 latent 加解耦 RoPE；打分公式不变，变的是 K/V 怎么来、怎么存。**
