import type { CustomerProfileSample } from "./entities.ts"

export interface CrmProfileRepository {
  list(): Promise<CustomerProfileSample[]>
  save(sample: CustomerProfileSample): Promise<void>
  remove(id: string): Promise<void>
  subscribe(
    onData: (samples: CustomerProfileSample[]) => void,
    onError?: (error: Error) => void,
  ): () => void
}
