import type {
  CustomerProfileFeatures,
  CustomerProfileSample,
  PurchaseOccasion,
  PurchasePriority,
} from "./entities.ts"

export type KnnNeighbor = {
  sample: CustomerProfileSample
  distance: number
  similarity: number
}

export type KnnVote = {
  categoryId: string
  categoryName: string
  count: number
  percentage: number
}

export type KnnPrediction = {
  predictedCategoryId: string
  predictedCategoryName: string
  confidence: number
  kUsed: number
  totalSamples: number
  votes: KnnVote[]
  neighbors: KnnNeighbor[]
}

const OCCASIONS: PurchaseOccasion[] = ["diario", "regalo", "evento"]
const PRIORITIES: PurchasePriority[] = ["precio", "moda", "calidad"]

type Bounds = {
  ageMin: number
  ageMax: number
  budgetMin: number
  budgetMax: number
  purchasesMin: number
  purchasesMax: number
}

function computeBounds(samples: CustomerProfileSample[], target: CustomerProfileFeatures): Bounds {
  let ageMin = target.age
  let ageMax = target.age
  let budgetMin = target.budget
  let budgetMax = target.budget
  let purchasesMin = target.monthlyPurchases
  let purchasesMax = target.monthlyPurchases

  for (const s of samples) {
    if (s.age < ageMin) ageMin = s.age
    if (s.age > ageMax) ageMax = s.age
    if (s.budget < budgetMin) budgetMin = s.budget
    if (s.budget > budgetMax) budgetMax = s.budget
    if (s.monthlyPurchases < purchasesMin) purchasesMin = s.monthlyPurchases
    if (s.monthlyPurchases > purchasesMax) purchasesMax = s.monthlyPurchases
  }

  return { ageMin, ageMax, budgetMin, budgetMax, purchasesMin, purchasesMax }
}

function minMax(value: number, min: number, max: number): number {
  if (max === min) return 0
  return (value - min) / (max - min)
}

function toFeatureVector(features: CustomerProfileFeatures, bounds: Bounds): number[] {
  const ageNorm = minMax(features.age, bounds.ageMin, bounds.ageMax)
  const budgetNorm = minMax(features.budget, bounds.budgetMin, bounds.budgetMax)
  const purchasesNorm = minMax(
    features.monthlyPurchases,
    bounds.purchasesMin,
    bounds.purchasesMax,
  )

  const occasionOneHot = OCCASIONS.map((item) => (features.occasion === item ? 1 : 0))
  const priorityOneHot = PRIORITIES.map((item) => (features.priority === item ? 1 : 0))

  return [ageNorm, budgetNorm, purchasesNorm, ...occasionOneHot, ...priorityOneHot]
}

function euclideanDistance(a: number[], b: number[]): number {
  let sum = 0
  for (let i = 0; i < a.length; i += 1) {
    const diff = a[i] - b[i]
    sum += diff * diff
  }
  return Math.sqrt(sum)
}

/**
 * Clasificador K-Nearest Neighbors (KNN) con normalización Min-Max
 * para variables numéricas y codificación One-Hot para variables categóricas.
 */
export function runKnnPrediction(
  samples: CustomerProfileSample[],
  target: CustomerProfileFeatures,
  requestedK: number,
): KnnPrediction | null {
  if (samples.length === 0) return null

  const kUsed = Math.max(1, Math.min(Math.floor(requestedK) || 1, samples.length))
  const bounds = computeBounds(samples, target)
  const targetVector = toFeatureVector(target, bounds)

  const scored: KnnNeighbor[] = samples
    .map((sample) => {
      const sampleVector = toFeatureVector(sample, bounds)
      const distance = euclideanDistance(targetVector, sampleVector)
      const similarity = Math.round((1 / (1 + distance)) * 100)
      return { sample, distance, similarity }
    })
    .sort((a, b) => a.distance - b.distance)

  const neighbors = scored.slice(0, kUsed)

  const bucket = new Map<
    string,
    { categoryId: string; categoryName: string; count: number; weight: number }
  >()

  for (const neighbor of neighbors) {
    const key = neighbor.sample.preferredCategoryId
    const weight = 1 / (neighbor.distance + 0.0001)
    const current = bucket.get(key)
    if (current) {
      current.count += 1
      current.weight += weight
    } else {
      bucket.set(key, {
        categoryId: neighbor.sample.preferredCategoryId,
        categoryName: neighbor.sample.preferredCategoryName,
        count: 1,
        weight,
      })
    }
  }

  const sortedVotes = [...bucket.values()].sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count
    return b.weight - a.weight
  })

  const winner = sortedVotes[0]
  const votes: KnnVote[] = sortedVotes.map((item) => ({
    categoryId: item.categoryId,
    categoryName: item.categoryName,
    count: item.count,
    percentage: Math.round((item.count / kUsed) * 100),
  }))

  return {
    predictedCategoryId: winner.categoryId,
    predictedCategoryName: winner.categoryName,
    confidence: Math.round((winner.count / kUsed) * 100),
    kUsed,
    totalSamples: samples.length,
    votes,
    neighbors,
  }
}
