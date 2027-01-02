---
title: Hadoop之MapReduce：分布式计算
tags: [Big Data]
createdAt: 2024-04-05
updatedAt: 2024-04-05
---

**MapReduce** 是 Hadoop 体系的**分布式计算模型**，负责把海量数据的计算分发到多台机器并行完成：用户只写 **Map（映射）** 和 **Reduce（归约）** 两个函数，数据切分、并行调度、**Shuffle 排序**、容错都交给框架处理。它与 HDFS 同批机器部署，靠**移动计算而不是移动数据**，以高吞吐换取高延迟，面向离线批处理。

## 为什么需要 MapReduce

- **单机算不过来**：GB、TB 级数据受单机 CPU、磁盘和内存限制，只能把计算拆开、分散到多台机器并行做。
- **编程模型极简**：用户只关心「每条记录怎么处理、同一 key 怎么汇总」，**并行化、分区、排序、容错、调度**全部由框架完成，不用自己写分布式通信与锁。
- **移动计算比移动数据便宜**：计算框架与 HDFS 部署在同一批机器上，Map 任务优先在数据副本所在节点执行，省掉跨网络搬运数据。
- **面向离线批处理**：擅长一次写入、多次读取的大规模统计任务，如日志统计、倒排索引、数据清洗，不追求低延迟。

## 编程模型：Map 与 Reduce

```text
map(k1, v1)          → list(k2, v2)        // 逐条处理输入记录，产出中间键值对
reduce(k2, list(v2)) → list(k3, v3)        // 同一 key 的所有 value 聚在一起归约
```

- **数据抽象是键值对**：输入输出都是 `(key, value)`，框架只负责按 key 分组、排序和传输，业务逻辑全在用户函数里。
- **WordCount 例子**：`map` 把每行拆成单词，输出 `(word, 1)`；`reduce` 把同一个单词的所有 `1` 求和，输出 `(word, 总次数)`。
- **天然可重跑**：中间结果和函数都是无状态键值对，任务失败换节点重算即可，这也是容错的基础。

## 整体流程

![MapReduce 整体流程：Input Split → Map → Combine / Partition → Shuffle & Sort → Reduce → Output](images/hadoop-mapreduce/overview.svg)

**看图要点**：输入按 HDFS Block 切成 Split，一个 Split 交给一个 Map 任务；Map 输出先 Combine 预聚合、再按 `hash(key) % R` 分区进入 Shuffle；Shuffle 把同 key 的数据聚到同一个 Reduce，结果写回 HDFS。

1. **Input Split（输入分片）**：InputFormat 把输入文件切成若干分片，默认分片大小等于 HDFS Block 大小（128MB）；分片是**逻辑切分**，记录不会跨分片断开，一个分片对应一个 Map 任务。
2. **Map**：逐条读取分片中的记录，调用 `map()` 输出中间键值对 `(k2, v2)`。
3. **Combine（可选）**：在 Map 端先对本地相同的 key 做一次预聚合（如 WordCount 先算局部和），减少要传输的数据量；只适用于满足**结合律与交换律**的逻辑（求平均不能直接复用 reducer）。
4. **Partition（分区）**：决定中间 key 交给哪个 Reduce，默认 `HashPartitioner` 为 `(key.hashCode() & Integer.MAX_VALUE) % R`，`R` 是 Reduce 任务数（默认 `1`）。
5. **Shuffle & Sort**：Map 端溢写、归并，Reduce 端拉取、归并排序，把相同 key 聚成一组（下一节展开）。
6. **Reduce**：对每个 key 调用一次 `reduce()`，遍历该 key 的 value 列表做汇总。
7. **Output**：每个 Reduce 任务产出自己的结果文件并写回 HDFS，如 `part-r-00000`、`part-r-00001`。

## Shuffle 与排序

![Shuffle 细节：Map 端环形缓冲区按 80% 溢写，归并后由 Reduce 经 HTTP 拉取并归并排序](images/hadoop-mapreduce/shuffle.svg)

**看图要点**：Map 输出先写入内存环形缓冲区，边写边按分区和 key 排序；达到阈值就溢写到本地磁盘，结束后归并成一个有序文件；Reduce 用 HTTP 把属于自己分区的数据拉到本地，归并排序后交给 `reduce()`。

- **Map 端环形缓冲区**：默认 `100MB`，写入时同时计算分区编号并按 key 做快排；达到 `80%` 阈值由后台线程溢写。
- **Spill（溢写）**：溢写前按分区排序，可选执行 Combiner；每个 spill 文件内部都是「先按分区、分区内按 key」有序的。
- **Merge（归并）**：Map 结束时把多个 spill 文件归并成一个；Map 输出**写在本地磁盘，不写 HDFS**。
- **Copy / Fetch（拉取）**：每个 Reduce 任务通过 HTTP 从所有 Map 任务拉取属于自己分区的数据。
- **Merge Sort 与分组**：拉取的数据在内存或磁盘归并排序，相同 key 聚成 `(k2, list(v2))`，再按 key 顺序依次调用 `reduce()`——**排序与分组由框架保证，用户函数里不用自己排**。
- **为什么慢也在这里**：Shuffle 前后要经历多次磁盘溢写、归并和网络拉取，是 MapReduce 高吞吐、高延迟的主要来源。
- **数据倾斜**：某个热点 key 的数据远多于其他 key，会让一个 Reduce 拖慢整个作业；常见解法是自定义 Partitioner 打散，或给热点 key 加随机前缀做二次聚合。

## 作业调度：MRv2 运行在 YARN 上

- **提交与启动**：作业提交到集群后先启动一个 **MRAppMaster**，它向 **ResourceManager** 申请 Container，再由 **NodeManager** 在对应节点启动 Map / Reduce 任务；AM 负责跟踪进度、重试失败任务，作业结束后注销自己。
- **并行度**：Map 任务数等于 Split 数；Reduce 任务数由用户指定（`R`），每个 Reduce 处理全部 Map 输出中属于自己分区的部分。
- **MRv1 的单点瓶颈**：1.x 时代由 **JobTracker** 同时负责资源管理与作业调度、**TaskTracker** 定期汇报心跳，集群规模一大 JobTracker 就成为瓶颈；2.x 起资源管理统一交给 YARN，MapReduce 只是其上的一种计算框架。
- **小文件问题**：输入有大量小文件会切出大量 Split、启动大量 Map 任务，调度开销超过计算本身，这也和 HDFS 为大文件设计的思路相呼应。

## 数据本地性：与 HDFS 的协作

- **同机部署**：同一批机器既跑 DataNode 也跑 NodeManager，Map 任务可以直接读本机磁盘上的 Block。
- **调度优先级**：Map 任务优先放到**输入副本所在节点**（node-local），其次同机架（rack-local），最后才跨机架；**移动计算比移动数据便宜**。
- **输入来自 HDFS**：分片按 HDFS Block 切分，读取时可从任意一个副本读，作业运行前与 NameNode 交互获取块位置。
- **输出回到 HDFS**：Reduce 结果写回 HDFS，由副本机制保证可靠，每个 Reduce 一个 `part` 文件。

## 容错与推测执行

- **任务失败重试**：任务抛异常或长时间无心跳，MRAppMaster 会在其他节点重新调度该任务；Map / Reduce 任务默认各允许重试 `4` 次。
- **已完成 Map 的输出丢失**：Map 输出存在运行节点的**本地磁盘**，节点宕机后 Reduce 拉不到数据，框架必须**重跑这些已完成的 Map 任务**。
- **AM 失败**：MRAppMaster 也可由 YARN 重新启动，从已完成任务的状态继续调度。
- **推测执行（Speculative Execution）**：某个任务明显慢于同批任务（机器慢、磁盘忙）会拖住整个作业，框架为它另起一份副本，**先完成的为准**，另一份 kill 掉。
- **提交与清理**：输出先写临时位置，作业全部成功才由 OutputCommitter 提交；失败作业的输出会被清理，避免脏数据。

## MapReduce 的局限

- **频繁落盘**：Map 输出多次溢写、归并，Reduce 再从磁盘拉取，中间结果反复读写磁盘，延迟高。
- **不擅长迭代**：机器学习、图计算要反复迭代同一份数据，每一轮都要重新读写 HDFS，开销巨大。
- **只适合离线批处理**：无法做到实时、低延迟或交互式查询。
- 后来 Spark、Flink 用内存计算与 DAG 调度取代了它的主流位置，但「分而治之 + Shuffle 按 key 聚合」仍是分布式计算的基础思想。

## 术语速查

| 术语 | 一句话解释 |
| --- | --- |
| MapReduce | Hadoop 分布式计算模型，分 Map 与 Reduce 两个阶段 |
| Input Split | 输入分片，默认按 128MB Block 切，一片对应一个 Map 任务 |
| Map | 映射阶段，逐条处理输入记录并输出中间键值对 |
| Reduce | 归约阶段，对同一 key 的所有 value 做汇总 |
| Combine | Map 端可选的本地预聚合，减少 Shuffle 数据量 |
| Partition | 按 `hash(key) % R` 决定中间 key 交给哪个 Reduce |
| Shuffle | Map 输出到 Reduce 输入之间的溢写、拉取、归并排序过程 |
| Spill | 环形缓冲区满 80% 后把排序数据溢写到本地磁盘 |
| MRAppMaster | MRv2 作业的调度与监控进程，向 RM 申请 Container |
| 数据本地性 | 优先把 Map 调度到输入副本所在节点，移动计算而非数据 |
| 推测执行 | 给明显变慢的任务多跑一份副本，先完成者为准 |
| Part 文件 | 每个 Reduce 任务的输出文件，如 `part-r-00000` |

> 记忆锚点：**MapReduce = Map + Reduce 两个函数 + Shuffle 按 key 归并排序：Split 决定 Map 并行度，hash(key) % R 决定归哪个 Reduce；靠 HDFS 数据本地性、任务重试与推测执行容错，代价是频繁落盘。**
