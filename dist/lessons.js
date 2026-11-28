// Each scenario describes a deterministic trace. An event contains the two
// downstream node values, the active node index, an event label, and its detail.
const groups = ['Storage foundations', 'Distributed systems', 'Data pipelines', 'Responsible design'];
const lessons = [
{
 id:'storage', group:0, title:'Storage & indexes', subtitle:'Find one key without reading the entire database.', chapter:4,
 nodes:['Client','Key index','Disk log'], setup:'A key-value store appends each update to a disk log. It keeps an in-memory map from each key to the offset of its latest record.',
 question:'After two writes to the same key, which value does an indexed lookup return?', options:['The first value','The latest value','Both values'], correct:1,
 scenarios:[['Index available','Follow the current offset.', [
 ['seat → @10','@10 open',1,'First write','Append open at offset 10 and point the index there.'],
 ['seat → @22','@22 held',2,'Second write','Append held at offset 22, then update the index. Offset 10 still exists.'],
 ['seek @22','held',2,'Point lookup','Read the record at offset 22 and return held.']]],
 ['Restart the process','The disk survives. The in-memory index is empty.',[
 ['empty','@10, @22',1,'Restart','The in-memory map disappears. The durable log remains.'],
 ['seat → @10','@10 open',2,'Replay begins','Read complete records in log order to rebuild the map.'],
 ['seat → @22','held',2,'Replay completes','The second record supersedes the first. The lookup works again.']]]],
 why:'An append-only file makes writes straightforward. A hash index gives fast point lookups when it fits in memory. It cannot efficiently answer ordered range queries by itself. The durable log is the source of truth, and the index can be reconstructed from it.',
 trade:'B-trees maintain sorted pages and support ranges. LSM trees write to memory and sorted runs, then merge runs in the background. Compaction reclaims obsolete versions but creates ongoing I/O, and reads may check several runs. A recovery log or an equivalent durability mechanism protects acknowledged writes from crashes.',
 check:['Why can removing offset 10 be safe after compaction?','Offset 22 holds the current value, provided no snapshot or recovery process still needs the old version.','All log offsets must stay valid forever.','A hash index stores every value on disk.'],
 recall:'Explain how a point lookup differs before and immediately after a restart.'
},
{
 id:'requirements', group:0, title:'Latency & reliability', subtitle:'Find the slow requests hidden by an average.',chapter:2,
 nodes:['Requests','Service','Latency report'], setup:'A booking endpoint gets 100 requests. Ninety-eight finish in 20 ms, and two take 2,000 ms. The team wants to know how the slowest users experience it.',
 question:'Using nearest-rank percentiles, what is p99?', options:['20 ms','59.6 ms','2,000 ms'], correct:2,
 scenarios:[['Normal traffic','Inspect the tail of 100 requests.',[
 ['98 fast','20 ms',1,'Fast requests','The first 98 observations in sorted order are 20 ms.'],
 ['2 slow','2,000 ms',1,'Slow requests','Observations 99 and 100 are both 2,000 ms.'],
 ['rank 99','p99 = 2,000 ms',2,'Percentile','The mean is 59.6 ms, yet p99 exposes a two-second tail.']]],
 ['Add fan-out','One page waits for ten independent requests.',[
 ['10 calls','waiting',1,'Dispatch','Each call independently has a 2% chance of taking two seconds.'],
 ['max of 10','1 − 0.98¹⁰',2,'Wait for all','The page is fast only if every call is fast.'],
 ['10 calls','≈18.3% slow',2,'Amplification','A 2% per-call slow rate becomes about 18.3% for pages under these assumptions.']]]],
 why:'A percentile answers how many observations fall at or below a latency. Rank-based p99 in 100 samples is the 99th smallest value. The workload and the sampling window both matter when you compare percentiles.',
 trade:'Parallel fan-out reduces the time spent serially but makes the slowest dependency matter more. A timeout can bound one request, while bounded retries and load shedding help prevent queue buildup. Track success rate alongside latency so dropped work remains visible.',
 check:['The median falls after a release but p99 rises. Which conclusion follows?','Typical requests got faster and the measured tail got slower.','Every request benefited.','The service is necessarily more reliable.'],
 recall:'Explain how an endpoint with a modest average can still produce a slow page.'
},
{
 id:'architecture', group:0, title:'System architecture', subtitle:'Keep analytical work from overwhelming checkout.',chapter:1,
 nodes:['Analyst','Orders DB','Warehouse'], setup:'An analyst scans every order to calculate monthly revenue. The same database handles short checkout transactions on a busy day.',
 question:'What can you route away from the checkout database to reduce resource contention?', options:['The full historical scan','Every new checkout write','All primary-key lookups'],correct:0,
 scenarios:[['Shared database','Run the scan on the checkout database.',[
 ['point writes','idle',1,'Baseline','Checkout normally writes a few rows per transaction.'],
 ['full scan','idle',1,'Report starts','The report competes for CPU, I/O, or cache with checkout.'],
 ['scan + writes','idle',1,'Shared resources','Checkout may slow even if it updates rows the analyst never locks.']]],
 ['Separate the workloads','Ingest accepted orders into an analytical copy.',[
 ['write order','no copy yet',1,'Checkout commits','The operational database is authoritative for the order.'],
 ['change feed','order imported',2,'Copy catches up','An ingestion pipeline transfers newly committed data.'],
 ['point writes','scan report',2,'Report runs','The scan uses separate analytical compute and may omit very recent orders.']]]],
 why:'An operational workload often issues short, selective reads and writes. Analytics often scans many records, projects a few columns, and aggregates. Their resource profiles differ. Derived data can be rebuilt from authoritative records if input history and transformations are retained.',
 trade:'A warehouse can use independent capacity and a columnar layout. You now own ingestion lag, schema mapping, reconciliation, and governance across two systems. A single-node database may still be easier to operate while the workload fits comfortably.',
 check:['A paid order is missing from a report a second after checkout. What should you inspect first?','Ingestion lag and the report snapshot cutoff.','Whether the report is the system of record.','The number of indexes on the report title.'],
 recall:'Describe which store owns the order and how a report can differ from it temporarily.'
},
{
 id:'models', group:0, title:'Data models', subtitle:'Compare embedding with referencing as data changes.',chapter:3,
 nodes:['Profile UI','Orders','Customers'], setup:'Each order displays the customer’s current display name. Initially, two orders belong to a customer named Ada.',
 question:'Which design requires changing only one stored record when Ada renames herself?',options:['Copy her name into each order','Store a customer reference in each order','Write a second name in every order'],correct:1,
 scenarios:[['Referenced name','Read orders and resolve the customer ID.',[
 ['#1, #2 → C7','C7 = Ada',2,'Initial state','Both orders carry the same customer ID.'],
 ['unchanged','C7 = Ada L.',2,'Rename','Update the customer row once.'],
 ['join C7','Ada L.',1,'Read','The join resolves the new display name for both orders.']]],
 ['Embedded name','Store an independent copy inside each order.',[
 ['#1 Ada, #2 Ada','C7 = Ada',1,'Initial state','Each order now contains a copy of the display name.'],
 ['copies remain','C7 = Ada L.',2,'Rename','Changing the profile leaves both order copies unchanged.'],
 ['#1 Ada L., #2 Ada','C7 = Ada L.',1,'Partial update','Updating only one copy leaves disagreement.']]]],
 why:'A data model controls which facts have an authoritative home and how queries reach them. Referencing a customer ID is natural for mutable shared data. Embedding related values can simplify reads when the values are owned by the parent and commonly read with it.',
 trade:'Query shape matters. A document is convenient for bounded aggregates. Relationships with many-to-many edges can be easier to express with joins or graph traversal. Intentional historical snapshots, such as a name printed on an invoice, should retain the historical value after a rename.',
 check:['An invoice should show the shipping address used for that order. What should you store?','A snapshot of the shipping address on the invoice.','Only a reference to the mutable profile address.','Only a pointer to the most recent invoice.'],
 recall:'Explain when two copies of a customer field are a bug and when they preserve history.'
},
{
 id:'encoding', group:0,title:'Schema evolution',subtitle:'Deploy a producer before all readers have upgraded.',chapter:5,
 nodes:['Order app','Encoded event','Old consumer'], setup:'A rolling release introduces a new writer. The old reader expects protocol field 1 to be the order ID. You want to add a promo code.',
 question:'Which evolution lets this old reader continue finding the order ID?',options:['Reuse field 1 for the promo code','Change field 1 to a different wire type','Keep field 1 and add optional field 2'],correct:2,
 scenarios:[['Add optional field','The old reader skips unknown fields.',[
 ['1 = O42','O42',2,'Before upgrade','Both versions agree that field 1 means order ID.'],
 ['1 = O42, 2 = VIP','waiting',1,'New writer','The writer emits a new optional field while preserving field 1.'],
 ['field 2 skipped','O42',2,'Old reader decodes','The known field still has the expected meaning.']]],
 ['Reuse field number','Replace order ID with the promo code at field 1.',[
 ['1 = O42','O42',2,'Before upgrade','The established reader expects an order ID at field 1.'],
 ['1 = VIP','waiting',1,'New writer','Both values are strings, so the wire type remains parseable.'],
 ['1 = VIP','looks up VIP',2,'Semantic break','Decoding succeeds, but the reader interprets a promo code as an order ID.']]]],
 why:'Encodings let components exchange data across process and version boundaries. Stable field identities and compatible types preserve meaning. Backward compatibility lets a new reader decode old data. Forward compatibility lets an old reader decode new data within the format’s rules.',
 trade:'Optional fields and sensible defaults support rolling changes, but changing units or meaning can break consumers even if decoding succeeds. Test old writer/new reader and new writer/old reader independently. Retained events may outlive the deployment by years.',
 check:['Which combination tests backward compatibility?','New reader with old data.','Old reader with new data.','New reader with new data only.'],
 recall:'Explain how a message can decode correctly and still break an old consumer.'
},
{
 id:'replication', group:1,title:'Replication & failover',subtitle:'Book a seat, delay replication, and see which writes survive failover.',chapter:6,
 nodes:['Client','Leader','Follower'], setup:'Both replicas show 12 seats. A booking writes 11 to the leader. The leader acknowledges the write, but its replication message is still in flight.',
 question:'If the client reads from the follower now, how many seats does it see?',options:['11 seats','12 seats','The request times out'],correct:1,
 scenarios:[['Asynchronous follower','The client can read while replication is in flight.',[
 ['12 seats','12 seats',-1,'Ready to book','Both copies start with the same value.'],
 ['11 seats','12 seats',1,'Leader commits','The leader stores 11 and acknowledges the client. The follower has yet to apply the update.'],
 ['11 seats','returns 12',2,'Follower read','The booking succeeded, but the follower returns its older local value.'],
 ['11 seats','11 seats',2,'Follower catches up','The follower applies the leader’s update. A repeat read now sees 11.']]],
 ['Route the read to the leader','Keep replication asynchronous and change the read target.',[
 ['12 seats','12 seats',-1,'Reset state','Each run starts with the same two copies.'],
 ['11 seats','12 seats',1,'Leader commits','As before, the client receives acknowledgment while the follower is behind.'],
 ['returns 11','12 seats',1,'Leader read','The client reads from the node that already applied its write.'],
 ['11 seats','11 seats',2,'Replication arrives','The follower eventually applies the write.']]]],
 why:'Replication keeps copies of the same data on multiple nodes. In single-leader replication, the leader establishes write order and followers apply those changes. An asynchronous acknowledgment says the leader accepted a write according to its durability policy. A follower can still lag behind.',
 trade:'Routing a user’s post-write reads to the leader, or waiting for a follower to reach the write’s log position, can provide read-your-writes. Waiting for a replica before acknowledging adds latency and can make writes depend on its health. If an asynchronous leader fails before an acknowledged change reaches the promoted follower, the change can be lost.',
 check:['A user edits their profile, then refreshes and sees the old name. What property did this session violate?','Read-your-writes.','Atomicity of the profile update.','Uniform distribution of keys.'],
 recall:'Explain how a write can succeed and a later read by the same user can still return old data.'
},
{
 id:'sharding',group:1,title:'Sharding & hot keys',subtitle:'Watch how routing decisions concentrate work.',chapter:7,
 nodes:['Request router','Shard A','Shard B'],setup:'Two shards each own a subset of keys. A popular ticket drop sends 900 writes per minute to one key, and all other keys together receive 100.',
 question:'If the hot key maps to shard A, can hashing ordinary keys evenly keep shard A near 50% of total writes?',options:['Yes, every write hashes independently','No, the same key always routes to A','Yes, adding replicas splits the key into different keys'],correct:1,
 scenarios:[['Hash by key','All updates for one key use the same destination.',[
 ['50 / min','50 / min',-1,'Before the drop','Ordinary keys are roughly balanced in this example.'],
 ['950 / min','50 / min',1,'Drop starts','All 900 hot-key writes route to A.'],
 ['95% of load','5% of load',1,'Skew','Hashing balances keys under assumptions about the distribution of work.']]],
 ['Split the counter key','Fan out commutative increments across two buckets.',[
 ['counter:0','counter:1',-1,'Create write buckets','This experiment is a view counter where increments commute.'],
 ['≈500 / min','≈500 / min',2,'Distribute increments','Assign each increment to one of the two appropriate bucket keys.'],
 ['partial total','partial total',2,'Read both','The display combines bucket totals and needs a snapshot if it requires an atomic view.']]]],
 why:'Sharding gives different machines ownership of different subsets of the dataset. Range sharding keeps nearby keys together and supports range scans, but sequential keys may concentrate writes. Hashing spreads unrelated keys and can turn range scans into scatter/gather.',
 trade:'Splitting a hot counter can work when writes are independently mergeable. A seat allocation invariant requires coordination across any split representation. Rebalancing shard sizes has a different purpose from redesigning a hot key.',
 check:['What does adding a follower to shard A accomplish in a single-leader setup?','It adds a copy of A and may offload reads, while A’s leader still handles its writes.','It divides the key ownership of A in half automatically.','It changes which keys hash to B.'],
 recall:'Explain why evenly distributed keys can still cause uneven load.'
},
{
 id:'transactions',group:1,title:'Transactions & isolation',subtitle:'Make two valid-looking transactions break a shared rule.',chapter:8,
 nodes:['Schedule','Transaction A','Transaction B'],setup:'At least one engineer must stay on call. A and B each start a snapshot transaction, see two people on call, and decide to remove themselves.',
 question:'With snapshot isolation and disjoint writes, what can the final state be?',options:['Zero engineers on call','One engineer on call by definition','Both transactions must abort'],correct:0,
 scenarios:[['Snapshot isolation','Each engineer updates a different row.',[
 ['sees A + B','sees A + B',-1,'Both read','Their snapshots agree that two engineers are on call.'],
 ['A goes off','B goes off',1,'Disjoint writes','They update different rows, so a same-row conflict check need not fire.'],
 ['committed','committed',2,'Write skew','The invariant breaks when both commits become visible.']]],
 ['Serializable execution','B checks the rule after A commits.',[
 ['sees A + B','waiting',1,'A reads','A sees that B remains on call.'],
 ['commits off','sees B only',2,'B reads','B observes the result of A’s committed transaction.'],
 ['off call','stays on call',2,'Invariant holds','B cannot safely remove the final engineer.']]]],
 why:'Atomicity groups a transaction’s effects. Isolation concerns how concurrent transactions observe each other. Snapshot isolation gives each transaction a stable view, but a stable past view can hide a dependency between two disjoint writes.',
 trade:'Serializable systems guarantee a result equivalent to some serial execution. Implementations may block or abort a transaction to enforce it, and applications must handle retries. Another design can explicitly lock an invariant row, if every code path follows the same protocol.',
 check:['Which change directly prevents the demonstrated write skew?','Enforce serializable execution and retry transactions that abort.','Make the two updates durable before acknowledging.','Add an index on engineer name.'],
 recall:'Trace how both transactions can make a locally reasonable decision and jointly violate the rule.'
},
{
 id:'network',group:1,title:'Timeouts & retries',subtitle:'Lose a response after a write has already taken effect.',chapter:9,
 nodes:['Client','Booking API','Reservations'],setup:'The server creates a reservation, but the response vanishes. The client times out and retries the same logical operation.',
 question:'If both attempts reach the server and it treats them independently, what is possible?',options:['No reservation can exist after a timeout','Two reservations exist','The network automatically combines them'],correct:1,
 scenarios:[['Plain retry','The API creates a new reservation on every request.',[
 ['request 1','1 booking',1,'First attempt','The server commits a booking.'],
 ['response lost','1 booking',1,'Client times out','From the client’s perspective, the request outcome is unknown.'],
 ['request 2','2 bookings',2,'Retry arrives','The API applies a second side effect.']]],
 ['Reuse an idempotency key','Persist the key with the booking as one atomic action.',[
 ['key K1','1 booking',1,'First attempt','The API commits a booking and records its result under K1.'],
 ['response lost','1 booking',1,'Client times out','The caller preserves the original operation key.'],
 ['key K1 again','1 booking',2,'Duplicate recognized','The API returns the prior result without creating a second booking.']]]],
 why:'A timeout tells a caller that an answer missed its deadline. The original request could be delayed, dropped, or committed with a lost response. A stable operation identity lets the receiver distinguish a retry from a new intent.',
 trade:'Deduplication must be durable and atomic with the side effect, or crashes leave gaps. Scope keys by caller and operation, compare payloads for repeated keys, and choose retention to cover retries. Use bounded retries with exponential backoff and jitter to avoid concentrating load during recovery.',
 check:['What should the client do with the key when retrying the same logical booking?','Reuse it for the retry.','Generate a new key after each timeout.','Use the same key for every future booking.'],
 recall:'Name two different server histories that can look identical to a client after a timeout.'
},
{
 id:'consensus',group:1,title:'Consensus & consistency',subtitle:'Try to commit when a network split isolates a node.',chapter:10,
 nodes:['Proposer','Majority side','Isolated side'],setup:'A three-voter system gets split into a group of two and a group of one. Assume a correctly implemented majority-based consensus protocol and a stable voting configuration.',
 question:'Which side can elect a leader and commit once it makes progress?',options:['The two-voter side','The one-voter side','Both sides independently'],correct:0,
 scenarios:[['Two available voters','A leader counts itself and obtains one more vote.',[
 ['voters A + B','voter C',-1,'Network split','A and B can communicate. C cannot reach either of them.'],
 ['2 of 3','1 of 3',1,'Election','A majority can elect a leader for a new term.'],
 ['commit possible','no majority',1,'Replicate','With the protocol’s commit rules satisfied, the majority side can commit.']]],
 ['One voter tries alone','Send a proposal to the isolated node.',[
 ['A + B','C receives write',2,'Isolated request','C may accept the client connection.'],
 ['unreachable','1 of 3',2,'No quorum','C cannot collect a second vote.'],
 ['other side live','cannot commit',2,'Client waits or fails','The isolated side cannot safely claim a successful commit.']]]],
 why:'Majorities in the same voting set intersect, giving a protocol a way to carry prior decisions into future leadership. Terms and voting rules prevent that overlap from being ignored. Consensus establishes an agreed sequence of decisions even when some participants fail.',
 trade:'Linearizability means completed operations appear atomic and respect real-time ordering. A consensus log can support it, but reads still need an appropriate protocol, such as a leader checking its authority with a quorum. A stale local follower read has weaker semantics.',
 check:['Can any one server return a linearizable read from its local state after a partition?','It needs a protocol-specific proof that the read is current.','Yes, having a local log is enough.','Yes, if its wall clock is newer.'],
 recall:'Explain why a minority side must sacrifice progress and how majority overlap helps preserve prior decisions.'
},
{
 id:'batch',group:2,title:'Batch processing',subtitle:'Follow order data through a distributed revenue report.',chapter:11,
 nodes:['Order files','Workers','Revenue report'],setup:'Two input files contain orders for both East and West. You want one output total per region.',
 question:'What must the pipeline do before one worker can compute the full East total?',options:['Sort all timestamps on every worker','Bring East inputs or partial totals together','Delete the West rows from storage'],correct:1,
 scenarios:[['Shuffle raw rows','Group all records by region across workers.',[
 ['East 20, West 5','empty',1,'Map file one','The first worker emits a region key and value for each row.'],
 ['East 7, West 3','group by key',1,'Shuffle','The second worker emits its rows. Both sets are routed by region.'],
 ['reduce totals','East 27, West 8',2,'Reduce','Each region’s reducer sees all of that region’s contributions.']]],
 ['Combine locally first','Each mapper adds local amounts before the shuffle.',[
 ['East 8 + 12','empty',1,'Local aggregation','The first worker replaces these two East rows with a partial total of 20.'],
 ['East 20 + 7','partial sums',1,'Shuffle','Transfer compact partial totals. Addition permits grouping these contributions.'],
 ['reduce totals','East 27, West 8',2,'Reduce','The same result can be computed with lower shuffle volume on larger inputs.']]]],
 why:'Batch jobs operate on bounded input. Map stages process splits independently, shuffle sends records with the same key together, and reduce combines them. Immutable input and deterministic logic make reruns easier to reason about.',
 trade:'A shuffle can dominate I/O, especially when one key is common. Local combines reduce network transfer for associative operations when their accumulator can be merged correctly. For an average, merge sums and counts rather than averaging unweighted worker averages.',
 check:['Workers process different numbers of rows. How should they combine averages?','Merge their sums and counts, then divide once.','Average each worker’s mean with equal weight.','Take the largest worker mean.'],
 recall:'Trace one order from its input file through a shuffle to the final aggregate.'
},
{
 id:'streams',group:2,title:'Stream processing',subtitle:'Decide which window gets a late-arriving event.',chapter:12,
 nodes:['Order event','Stream job','Minute totals'],setup:'An order happened at 10:00:45. After a network delay it reaches the job at 10:01:15. The job allows late events to update the 10:00 window.',
 question:'Which minute does an event-time aggregation assign the order to?',options:['10:01','Whichever window first emits','10:00'],correct:2,
 scenarios:[['Event time','Assign windows from the timestamp on the event.',[
 ['waiting','10:00 open',-1,'Order occurs','The event records 10:00:45 at its source.'],
 ['arrival 10:01:15','late event',1,'Delayed arrival','Arrival time differs from the time recorded in the event.'],
 ['timestamp 10:00:45','10:00 + 1',2,'Assign window','The event updates the earlier minute under the configured late-data policy.']]],
 ['Processing time','Assign windows from when the job sees the event.',[
 ['waiting','10:00 open',-1,'Order occurs','The stream job has yet to receive the event.'],
 ['arrival 10:01:15','10:01 open',1,'Delayed arrival','The job uses its current time.'],
 ['clock 10:01:15','10:01 + 1',2,'Assign window','The later minute gets the event even though the underlying order happened earlier.']]]],
 why:'Event time describes when a source says something happened. Processing time describes when a processor handles it. A watermark estimates event-time progress, and the late-data policy determines whether a result can be updated once first emitted.',
 trade:'Waiting longer can improve completeness while delaying results and retaining more state. Early emissions keep dashboards fresh and may need corrections. Consumers should distinguish an update to a window total from a new increment.',
 check:['Why might the job emit a revised total for a window it already displayed?','An allowed late event arrived with an event time in that window.','Every record is automatically processed twice.','An event-time window always follows arrival time.'],
 recall:'Explain the two timestamps on the delayed order and how each changes an aggregation.'
},
{
 id:'dataflow',group:2,title:'Derived views & CDC',subtitle:'Recover an out-of-sync search index from committed data.',chapter:13,
 nodes:['Order service','Database log','Search index'],setup:'An order update must reach a database and a search index. Search can lag briefly, but the team needs to recover after a crash.',
 question:'What lets the indexer resume from a durable record of committed database changes?',options:['An independent second write by the request thread','Change data capture from the database log','An in-memory flag in the request thread'],correct:1,
 scenarios:[['Log-based CDC','Resume a consumer from its last checkpoint.',[
 ['order paid @51','pending',1,'Commit','The authoritative order update is durable in the database.'],
 ['retained @51','indexer paused',2,'Indexer crashes','The committed change remains in the retained database change stream.'],
 ['replay @51','order paid',2,'Recover','The indexer applies the upsert and advances its checkpoint after success.']]],
 ['Direct dual write','Crash between two independent writes.',[
 ['order paid','order pending',1,'First write succeeds','The database now says paid.'],
 ['request ends','order pending',2,'Crash','The service dies before it calls the index.'],
 ['order paid','stale view',2,'Restart','A separate reconciliation mechanism is needed to find the missed update.']]]],
 why:'Derived views can be rebuilt from authoritative state or a sufficient change history. CDC publishes committed database changes. An indexer can resume from a position, and may see a record again if it crashed after applying it but before recording the checkpoint.',
 trade:'Retain enough history to recover or pair a consistent snapshot with a log position. Make updates idempotent or version-aware to protect against replay. Show users freshness when index lag is meaningful. Ordering, retention, deletes, and schema changes need explicit handling.',
 check:['What can happen if the indexer crashes after applying @51 but before checkpointing it?','It may replay @51.','The committed database write rolls back.','The log must advance past @51 automatically.'],
 recall:'Describe the crash window in a dual write and how a log-backed design changes recovery.'
},
{
 id:'privacy',group:3,title:'Data responsibility',subtitle:'Trace how one unnecessary field expands the data footprint.',chapter:14,
 nodes:['Booking app','Event store','Dashboard'],setup:'The team wants conversion counts by city and day. A proposed event schema includes each user’s exact home address.',
 question:'Which event is sufficient for the stated metric and collects less personal data?',options:['User ID, address, and payment method','Exact address and city','City, day, and conversion status'],correct:2,
 scenarios:[['Minimize collection','Emit only fields the count needs.',[
 ['city + day','awaiting data',1,'Collect','The app emits city, day, and conversion status.'],
 ['bounded retention','aggregate only',2,'Aggregate','The dashboard receives grouped counts.'],
 ['older events expire','counts remain',2,'Retention','The system removes old raw events according to its policy.']]],
 ['Collect exact address','Copy a more identifying field into the pipeline.',[
 ['includes address','awaiting data',1,'Collect','The raw event contains a household-level detail.'],
 ['address copied','count unchanged',2,'Downstream copies','The metric gains no extra information from the address.'],
 ['delete request','find copies',2,'Lifecycle','A correction or deletion must account for where the extra data traveled.']]]],
 why:'Design choices determine which facts get collected, how many systems hold them, and who can inspect them. City plus date can still reveal information in small groups, so aggregation alone is only one part of reducing exposure.',
 trade:'Set a clear purpose, retention limit, and access policy. Verify that deletion reaches derived stores where required. Small cohort suppression can reduce disclosure risk. If the resulting data drives decisions, also examine who is missing or misrepresented and how feedback loops can compound those errors.',
 check:['A dashboard exposes a count of one for a very small cohort. What is a reasonable design response?','Review identifiability and consider suppressing or grouping small counts.','Assume all aggregates are anonymous.','Collect exact addresses to validate the count.'],
 recall:'Explain how removing one unnecessary field from collection changes downstream responsibilities.'
}
];
