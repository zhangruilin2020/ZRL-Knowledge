---
title: Hadoop之HDFS：分布式存储
tags: [Big Data]
createdAt: 2024-03-21
updatedAt: 2024-03-21
---

**HDFS（Hadoop Distributed File System）** 是 Hadoop 体系的**分布式文件系统**，负责把海量数据可靠地存到多台机器上；同一体系里的 **MapReduce** 负责分布式计算（原理另文展开）。它的核心思路是**分块 + 多副本 + 元数据集中管理**：文件切成固定大小的 Block 分散存到 DataNode，NameNode 记录「文件 → 块 → 节点」的映射，Client 拿到位置后直接读写 DataNode。

## 为什么需要 HDFS

- **硬件故障是常态**：集群由大量廉价机器组成，节点和磁盘随时可能坏；HDFS 靠**多副本冗余**保证数据不丢，而不是依赖昂贵的可靠硬件。
- **一次写入、多次读取**：数据写完基本不再修改，读取以**大块顺序流式读**为主，追求高吞吐而不是低延迟。
- **面向超大文件**：目标场景是 GB、TB 甚至更大的文件，大块切分让单个大文件也能分散到多台机器并行读写。
- **移动计算比移动数据便宜**：HDFS 与计算节点通常部署在同一批机器上，MapReduce 等计算框架尽量把任务调度到数据所在节点（**数据本地性**），减少网络传输。
- **元数据与数据分离**：NameNode 只管命名空间和块映射，文件内容全部由 DataNode 写本地磁盘；元数据量小，可以全部放内存快速查找。

## 整体架构

![HDFS 整体架构：Client 向 NameNode 请求元数据后直连 DataNode 读写数据，SecondaryNameNode 定期合并 fsimage 与 edits](images/hadoop-hdfs/architecture.svg)

**看图要点**：Client 先找 NameNode 要「块在哪台机器」，再直接连 DataNode 读写；NameNode 不经过实际数据流，只维护元数据；DataNode 定时心跳和块汇报，SecondaryNameNode 负责 checkpoint。

- **NameNode（主节点）**：管理文件系统命名空间和元数据——目录树、文件 → Block 列表、Block 位置映射；元数据常驻内存，并通过 edits 日志与 fsimage 快照持久化。
- **DataNode（从节点）**：真正存数据的地方，每个 Block 以本地文件形式存在磁盘；定期向 NameNode 发心跳、汇报自己持有的 Block。
- **Client（客户端）**：先向 NameNode 申请元数据或块位置，再直接与 DataNode 建立连接读写；写数据时把数据推入 DataNode 组成的 pipeline。
- **SecondaryNameNode（辅助节点）**：定期把 NameNode 的 fsimage 与 edits 合并成新的 fsimage，缩短 NameNode 重启时的恢复时间；它不接收写请求，**不是 NameNode 的热备**。

## 分块与副本

- **Block（块）**：文件按固定大小切分，Hadoop 2.x 起默认 **128MB**（早期为 64MB）。最后一块不足 128MB 时，只占用实际大小。
- **为什么块这么大**：减少寻址开销、让一次磁盘传输时间远大于寻址时间；大块也便于把一个大文件拆到多台机器上并行读写。
- **副本（Replication）**：每个 Block 默认保存 **3 份**（副本因子 `3`），分别放在不同 DataNode 上；DataNode 故障时可以直接读其他副本。
- **机架感知放置（Rack Awareness）**：3 副本的放置策略为——
  - 第 1 份：Client 所在节点（若 Client 不在集群内，则在集群中选一个合适的节点）；
  - 第 2 份：同机架的另一台 DataNode；
  - 第 3 份：不同机架的 DataNode。
  这样既保证本地读带宽，又能在整个机架故障时保住数据，同时控制跨机架流量。
- **Block 是容错的基本单位**：校验和、复制、删除都以 Block 为单位；NameNode 记录「文件由哪些 Block 组成」以及每个 Block 在哪些 DataNode 上。

## NameNode 元数据与持久化

- **内存元数据**：目录与文件树（INode）、文件 → Block 列表、文件属性（权限、修改时间等）都放在 NameNode 内存里，查找快。
- **fsimage**：某一时刻元数据的完整快照，存放在磁盘上。
- **edits**：编辑日志（WAL）。所有命名空间修改（create、rename、delete 等）先追加写入 edits，再修改内存；NameNode 重启时靠它恢复增量。
- **启动流程**：加载 fsimage → 回放 edits → 等待 DataNode 做**块汇报（Block Report）**以重建 Block → DataNode 映射 → 退出**安全模式（Safemode）**后才对外提供完整服务。
- **块位置不在磁盘里**：NameNode 内存中的 Block → DataNode 映射由 DataNode 启动时的块汇报重建，不是从 fsimage 直接恢复的。
- **SecondaryNameNode 的 checkpoint**：周期性拉取 fsimage 和 edits，在本地合并生成新的 fsimage 再交还 NameNode，避免 edits 无限增长、缩短重启回放时间；它不处理写请求，不能替代 NameNode。

## 写入流程：pipeline

![HDFS 写入流程：Client 切块后沿 Client → DN1 → DN2 → DN3 的 pipeline 逐跳发送 packet，ack 逆向回传](images/hadoop-hdfs/write-pipeline.svg)

**看图要点**：Client 先向 NameNode 申请建文件并拿到目标 DataNode 列表，再把数据切成 packet 沿 pipeline 串行发送；每个 DataNode 写本地磁盘并转发给下游，ack 从下游逐跳回传，Client 收到确认才算写入成功。

1. **Client 发起 create**：向 NameNode 请求创建文件；NameNode 检查权限与路径，创建文件 INode（记入 edits），返回输出流。
2. **建立 pipeline**：Client 按 Block 写数据，对每个 Block 向 NameNode 申请 DataNode 列表（按副本因子和机架感知选点），排列成 pipeline：`Client → DN1 → DN2 → DN3`。
3. **切 packet 流式发送**：Client 把 Block 数据切成 packet（默认 `64KB`），每个 packet 包含数据 chunk 和校验和 checksum，先发给 DN1。
4. **逐跳转发与落盘**：DN1 把 packet 写入本地磁盘，同时转发给 DN2；DN2 同样写入并转发给 DN3；DN3 写完结束。
5. **ack 逆向回传**：DN3 确认后回 ack 给 DN2，再经 DN1 传回 Client；Client 维护确认队列，只有收到 ack 的 packet 才认为已成功写入。
6. **块结束与文件关闭**：一个 Block 的所有 packet 确认完毕后关闭该块 pipeline，继续写下一个 Block；全部写完调用 close，NameNode 提交完整元数据。
   - 写入中若某个 DataNode 故障：关闭当前 pipeline 并移除故障节点，未确认的 packet 换上新节点重建 pipeline 重发，已确认的 packet 不回滚，缺少的副本之后由 NameNode 补齐。

## 读取流程

![HDFS 读取流程：Client 向 NameNode 请求块位置，按距离排序后直连最近的 DataNode 读取并校验 checksum](images/hadoop-hdfs/read-flow.svg)

**看图要点**：NameNode 只返回每个 Block 所在的 DataNode 列表并按网络距离排序；Client 用 `DFSInputStream` 选最近的副本直连读取，边读边校验 checksum，发现坏块就上报 NameNode 并切换副本。

1. **open 文件**：Client 向 NameNode 发起 open，请求读取文件。
2. **NameNode 返回块位置**：NameNode 返回该文件每个 Block 所在的 DataNode 列表，并按网络距离排序（本节点 → 同机架 → 跨机架）。
3. **直连读取**：Client 侧 `DFSInputStream` 选距离最近的 DataNode，按 Block 顺序直接读取；**数据流不经过 NameNode**。
4. **边读边校验**：每个 chunk 带 checksum，读取时逐一校验；若校验失败或 DataNode 无响应，Client 把坏块/坏节点上报 NameNode，改读下一个副本。
5. **关闭**：所有 Block 读完，关闭输入流。

## 心跳、块汇报与故障恢复

- **心跳（Heartbeat）**：DataNode 默认每 `3s` 向 NameNode 发一次心跳，报告存活状态与磁盘容量。
- **判定死亡**：NameNode 超过默认 `10 分 30 秒`（`2 × recheck 间隔 + 10 × 心跳间隔`）没收到某 DataNode 的心跳，就把它标记为 dead。
- **自动复制恢复**：dead 节点上的 Block 变成「缺副本」，NameNode 从其他存活副本复制到新的 DataNode，直到恢复默认 3 副本。
- **块汇报（Block Report）**：DataNode 启动后把本地持有的全部 Block 列表汇报给 NameNode，NameNode 以此重建内存中的 Block → DataNode 映射，并校验副本是否完整。
- **数据损坏检测**：DataNode 后台定期运行 BlockScanner 扫描本地块并校验 checksum，发现损坏上报 NameNode；读取时 Client 也会校验，发现问题同样上报。NameNode 随后用正常副本复制修复。
- **安全模式（Safemode）**：NameNode 启动初期只接受元数据读取，等 DataNode 汇报的块比例达到阈值（默认 `99.99%`）才退出，避免把不完整的块位置对外服务。

## 术语速查

| 术语 | 一句话解释 |
| --- | --- |
| HDFS | Hadoop 分布式文件系统，负责海量数据的分布式存储 |
| NameNode | 主节点，内存管理命名空间与「文件 → 块 → 节点」元数据 |
| DataNode | 从节点，本地磁盘上实际存 Block，定期心跳与块汇报 |
| SecondaryNameNode | 辅助节点，定期合并 fsimage 与 edits；不是热备 |
| Block | 文件切分单位，默认 128MB，也是复制与容错的基本单位 |
| 副本因子（Replication Factor） | 每个 Block 保存的副本份数，默认 3 |
| 机架感知（Rack Awareness） | 按机架放置副本，默认 3 副本为同机架 2 份 + 跨机架 1 份 |
| fsimage | 元数据某一时刻的完整快照 |
| edits | 命名空间修改的编辑日志（WAL），重启时回放 |
| Safemode | 安全模式，NameNode 启动等待块汇报期间的只读保护状态 |
| Pipeline | Client 与多个 DataNode 串行组成的数据写入链路 |
| Packet | pipeline 传输数据的最小单位，默认 64KB，含数据与校验和 |
| Checksum | 校验和，读取或扫描时检测 Block 数据是否损坏 |
| Block Report | 块汇报，DataNode 启动时向 NameNode 上报持有的 Block 列表 |
| Heartbeat | 心跳，DataNode 定期向 NameNode 报告存活，默认 3s |

> 记忆锚点：**HDFS = 大块（128MB）+ 多副本（3 份）+ 元数据集中（NameNode 内存 + edits / fsimage）：Client 只向 NameNode 要位置，数据读写直连 DataNode；靠心跳、块汇报与副本复制实现容错。**
