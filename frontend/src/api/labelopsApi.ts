import type {
  Annotation,
  CreateDatasetInput,
  Dataset,
  ImportJsonlInput,
  ImportResult,
  PaginatedTasks,
  PlatformStats,
  Review,
  Role,
  SubmitAnnotationInput,
  SubmitAnnotationResponse,
  SubmitReviewInput,
  SubmitReviewResponse,
  TaskStatus
} from '../types/domain';

export type TaskQuery = {
  datasetId?: string;
  status?: TaskStatus;
  keyword?: string;
  page?: number;
  pageSize?: number;
};

export type Credentials = {
  role: Role;
  username: string;
};

export type LabelOpsApi = {
  setCredentials(credentials: Credentials): void;
  listDatasets(): Promise<Dataset[]>;
  createDataset(input: CreateDatasetInput): Promise<Dataset>;
  deleteDataset(id: string): Promise<void>;
  listTasks(query?: TaskQuery): Promise<PaginatedTasks>;
  listAnnotations(taskId?: string): Promise<Annotation[]>;
  listReviews(taskId?: string): Promise<Review[]>;
  createAnnotation(input: SubmitAnnotationInput): Promise<SubmitAnnotationResponse>;
  createReview(input: SubmitReviewInput): Promise<SubmitReviewResponse>;
  importTasks(input: ImportJsonlInput): Promise<ImportResult>;
  getDashboardStats(datasetId: string): Promise<PlatformStats>;
  exportReviewedJsonl(datasetId: string): Promise<string>;
};

export type HttpApiOptions = {
  baseUrl?: string;
  fetchImpl?: typeof fetch;
};

const DEFAULT_API_BASE_URL = import.meta.env.VITE_LABEL_OPS_API_URL ?? '/api';
const DEFAULT_CREDENTIALS: Credentials = {
  role: 'admin',
  username: 'super_admin'
};

function normalizeBaseUrl(value: string): string {
  return value.replace(/\/$/, '');
}

function toQueryString(query?: Record<string, string | number | undefined>): string {
  const params = new URLSearchParams();
  Object.entries(query ?? {}).forEach(([key, value]) => {
    if (value !== undefined && value !== '') {
      params.set(key, String(value));
    }
  });
  const value = params.toString();
  return value ? `?${value}` : '';
}

async function parseApiError(response: Response): Promise<Error> {
  try {
    const body = (await response.json()) as { error?: string };
    return new Error(body.error ?? `LabelOps API ${response.status}: ${response.statusText}`);
  } catch (error) {
    return new Error(`LabelOps API ${response.status}: ${response.statusText}`, { cause: error });
  }
}

export function createHttpLabelOpsApi(options: HttpApiOptions = {}): LabelOpsApi {
  const baseUrl = normalizeBaseUrl(options.baseUrl ?? DEFAULT_API_BASE_URL);
  const fetchImpl = options.fetchImpl ?? fetch;
  let credentials = DEFAULT_CREDENTIALS;

  function headers(extra?: HeadersInit): HeadersInit {
    return {
      'Content-Type': 'application/json',
      'X-User-Role': credentials.role,
      'X-Username': credentials.username,
      ...extra
    };
  }

  async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await fetchImpl(`${baseUrl}${path}`, {
      ...init,
      headers: headers(init?.headers)
    });

    if (!response.ok) {
      throw await parseApiError(response);
    }

    return response.json() as Promise<T>;
  }

  return {
    setCredentials(nextCredentials: Credentials): void {
      credentials = nextCredentials;
    },
    listDatasets: (): Promise<Dataset[]> => requestJson<Dataset[]>('/datasets'),
    createDataset: (input: CreateDatasetInput): Promise<Dataset> =>
      requestJson<Dataset>('/datasets', {
        method: 'POST',
        body: JSON.stringify(input)
      }),
    deleteDataset: async (id: string): Promise<void> => {
      const response = await fetchImpl(`${baseUrl}/datasets/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: headers()
      });
      if (!response.ok) {
        throw await parseApiError(response);
      }
    },
    listTasks: (query?: TaskQuery): Promise<PaginatedTasks> =>
      requestJson<PaginatedTasks>(`/tasks${toQueryString(query)}`),
    listAnnotations: (taskId?: string): Promise<Annotation[]> =>
      requestJson<Annotation[]>(`/annotations${toQueryString({ taskId })}`),
    listReviews: (taskId?: string): Promise<Review[]> =>
      requestJson<Review[]>(`/reviews${toQueryString({ taskId })}`),
    createAnnotation: (input: SubmitAnnotationInput): Promise<SubmitAnnotationResponse> => {
      const { annotator: _ignoredAnnotator, ...body } = input;
      return requestJson<SubmitAnnotationResponse>('/annotations', {
        method: 'POST',
        body: JSON.stringify(body)
      });
    },
    createReview: (input: SubmitReviewInput): Promise<SubmitReviewResponse> => {
      const { reviewer: _ignoredReviewer, ...body } = input;
      return requestJson<SubmitReviewResponse>('/reviews', {
        method: 'POST',
        body: JSON.stringify(body)
      });
    },
    importTasks: (input: ImportJsonlInput): Promise<ImportResult> =>
      requestJson<ImportResult>('/tasks/import-jsonl', {
        method: 'POST',
        body: JSON.stringify(input)
      }),
    getDashboardStats: (datasetId: string): Promise<PlatformStats> =>
      requestJson<PlatformStats>(`/stats/dashboard${toQueryString({ datasetId })}`),
    exportReviewedJsonl: async (datasetId: string): Promise<string> => {
      const response = await fetchImpl(`${baseUrl}/exports/reviewed-jsonl${toQueryString({ datasetId })}`, {
        headers: headers()
      });
      if (!response.ok) {
        throw await parseApiError(response);
      }
      return response.text();
    }
  };
}

export const httpLabelOpsApi = createHttpLabelOpsApi();
