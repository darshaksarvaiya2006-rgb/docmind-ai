"""Simple RAG evaluation script — measures accuracy, hallucination safety, and latency."""

import sys
import httpx

API_BASE = "http://127.0.0.1:8000"


def run_eval(doc_id: str, test_cases: list[dict], top_k: int = 4) -> None:
    passed = 0
    total_latency = 0
    total_tokens = 0

    print(f"\nEvaluating doc_id={doc_id} ({len(test_cases)} questions, top_k={top_k})\n")

    for i, case in enumerate(test_cases, start=1):
        res = httpx.post(
            f"{API_BASE}/api/v1/chat/ask",
            json={"doc_id": doc_id, "question": case["question"], "top_k": top_k},
            timeout=60.0,
        )
        res.raise_for_status()
        data = res.json()

        answer_lower = data["answer"].lower()
        expected = [kw.lower() for kw in case["expected_keywords"]]
        ok = all(kw in answer_lower for kw in expected)

        passed += int(ok)
        total_latency += data["latency_ms"]
        total_tokens += data["total_tokens"] or 0

        badge = "PASS" if ok else "FAIL"
        print(f"[{badge}] Q{i}: {case['question']}")
        print(f"       latency={data['latency_ms']}ms | tokens={data['total_tokens']}")
        if not ok:
            print(f"       expected keywords: {expected}")
            print(f"       got: {data['answer'][:160]}")

    accuracy = (passed / len(test_cases)) * 100
    avg_latency = total_latency / len(test_cases)
    print("\n--- Summary ---")
    print(f"Score:       {passed}/{len(test_cases)} ({accuracy:.0f}%)")
    print(f"Avg latency: {avg_latency:.0f} ms")
    print(f"Total tokens:{total_tokens}\n")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python eval.py <DOC_ID>")
        sys.exit(1)

    target_doc_id = sys.argv[1]

    # Customize these questions to match your uploaded PDF!
    sample_tests = [
        {
            "question": "List the project names mentioned in this document.",
            "expected_keywords": ["rushabh", "simran"],
        },
        {
            "question": "What is the capital city of France?",
            "expected_keywords": ["could not find"],
        },
    ]

    run_eval(target_doc_id, sample_tests)