import express from "express";

const app = express();

app.use(express.json());

const todos = [
    {
        id: 1,
        name: "go to market",
        description: "go to market and buy a fish",
    },
    {
        id: 2,
        name: "study",
        description: "finish backend development",
    },
    {
        id: 3,
        name: "code",
        description: "build a todo app",
    },
];

app.get("/", (req, res) => {
    res.send("Todo api Running");
});


app.get("/todos/:id", (req, res) => {
    const id = Number(req.params.id);

    const todo = todos.find((t) => t.id === id);

    if (!todo) {
        return res.status(404).json({
            success: false,
            message: "todo not found",
        });
    }

    return res.status(200).json({
        success: true,
        data: todo,
    });
});

app.post("/todos", (req, res) => {
    const { name, description } = req.body ?? {};
    


    if (!name || !description) {
        return res.status(400).json({
            success: false,
            message: "name or description not sent in body",
        });
    }

    const newTodo = {
        id: todos.length + 1,
        name: name.trim(),
        description: description.trim(),
    };

    todos.push(newTodo);

    return res.status(201).json({
        success: true,
        data: newTodo,
    });
});

app.put("/todos/:id", (req, res) => {
    const id = Number(req.params.id);

    const idx = todos.findIndex((t) => t.id === id);

    if (idx === -1) {
        return res.status(404).json({
            success: false,
            message: "todo not found",
        });
    }

    const { name, description } = req.body ?? {};

    if (!name || !description) {
        return res.status(400).json({
            success: false,
            message: "name or description not sent in body",
        });
    }

    todos[idx].name = name.trim();
    todos[idx].description = description.trim();

    return res.status(200).json({
        success: true,
        data: todos[idx],
    });
});

app.delete("/todos/:id", (req, res) => {
    const id =  Number(req.params.id);

    const todo = todos.find((todo) => todo.id === id);

    todos.pop(todo);

    return res.status(200).json({
        message : "todo deleted successfully",
    });
})

app.get("/todos", (req, res) => {
    res.json(todos);
});

app.listen(3000, () => {
    console.log("server is running on port 3000");
});